<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class StockServiceConcurrencyTest extends TestCase
{
    use RefreshDatabase {
        refreshDatabase as private refreshDatabaseTrait;
    }

    /**
     * Guard before RefreshDatabase's migrate:fresh runs. The trait method is
     * delegated to only after the driver and exact database name are approved.
     */
    public function refreshDatabase()
    {
        $this->requireIsolatedPostgresDatabase();

        $this->refreshDatabaseTrait();
    }

    public function test_two_concurrent_sale_decrements_cannot_oversell_stock(): void
    {
        // Defense in depth for the test body; the real pre-migration guard is
        // refreshDatabase() above.
        $this->requireIsolatedPostgresDatabase();

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            $user = User::factory()->create([
                'role' => 'cashier',
                'is_active' => true,
            ]);

            $category = Category::create(['name' => 'Kategori Konkurensi ' . uniqid()]);

            $product = Product::create([
                'category_id' => $category->id,
                'name' => 'Produk Konkurensi ' . uniqid(),
                'sku' => 'CONC-' . uniqid(),
                'cost_price' => '1000.00',
                'selling_price' => '2000.00',
                'stock_quantity' => 1,
                'unit' => 'pcs',
                'minimum_stock' => 0,
                'is_active' => true,
            ]);

            $transactionA = $this->makeTransaction($user, 'A');
            $transactionB = $this->makeTransaction($user, 'B');

            [$resultA, $resultB] = $this->runConcurrentDecrements(
                [$user->id, $product->id, $transactionA->id],
                [$user->id, $product->id, $transactionB->id],
            );

            $this->assertSame('A', $resultA['worker'] ?? null, json_encode($resultA));
            $this->assertSame('B', $resultB['worker'] ?? null, json_encode($resultB));
            $this->assertSame('pos_test', $resultA['database'] ?? null, json_encode($resultA));
            $this->assertSame('pos_test', $resultB['database'] ?? null, json_encode($resultB));
            $this->assertTrue(
                $resultA['barrier_reached'] ?? false,
                'Worker A did not report barrier participation: ' . json_encode($resultA),
            );
            $this->assertTrue(
                $resultB['barrier_reached'] ?? false,
                'Worker B did not report barrier participation: ' . json_encode($resultB),
            );

            $results = [$resultA['result'] ?? null, $resultB['result'] ?? null];
            sort($results);

            $this->assertSame(
                ['insufficient', 'ok'],
                $results,
                'Expected exactly one success and one insufficient-stock failure: ' . json_encode([$resultA, $resultB]),
            );

            $this->assertSame(0, $product->fresh()->stock_quantity);

            $sales = StockMovement::where('movement_type', 'sale')->get();

            $this->assertCount(1, $sales);
            $this->assertSame(1, $sales->first()->stock_before);
            $this->assertSame(0, $sales->first()->stock_after);
            $this->assertSame(1, $sales->first()->quantity);
        } finally {
            DB::statement('TRUNCATE TABLE stock_movements, transaction_items, transactions, products, categories, users RESTART IDENTITY CASCADE');
            DB::beginTransaction();
        }
    }

    private function makeTransaction(User $user, string $suffix): Transaction
    {
        return Transaction::create([
            'transaction_number' => 'TRX-CONC-' . $suffix . '-' . uniqid(),
            'user_id' => $user->id,
            'total_amount' => 1000,
            'amount_received' => 1000,
            'change_amount' => 0,
        ]);
    }

    private function requireIsolatedPostgresDatabase(): void
    {
        if (app()->environment('production')) {
            $this->markTestSkipped('Stock concurrency test must not run in production.');
        }

        $driver = DB::getDriverName();

        if ($driver !== 'pgsql') {
            $this->markTestSkipped("Stock concurrency test requires PostgreSQL; current driver: {$driver}.");
        }

        $database = DB::connection()->getDatabaseName();

        if ($database !== 'pos_test') {
            $this->markTestSkipped("Stock concurrency test only runs against pos_test; current database: {$database}.");
        }
    }

    /**
     * Run two separate PHP processes that each boot Laravel and call
     * StockService::decrementForSale() on the same product. A file barrier keeps
     * both workers ready before either performs its decrement, and both workers
     * must explicitly report that they passed the barrier.
     */
    private function runConcurrentDecrements(array $workerAArgs, array $workerBArgs): array
    {
        $workerScript = <<<'PHP'
$baseDir = $argv[6];
require $baseDir . '/vendor/autoload.php';
$app = require $baseDir . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

[$workerId, $userId, $productId, $transactionId, $barrierFile] = array_slice($argv, 1, 5);

$database = Illuminate\Support\Facades\DB::connection()->getDatabaseName();

if ($database !== 'pos_test') {
    echo json_encode([
        'result' => 'unsafe_db',
        'database' => $database,
        'barrier_reached' => false,
        'worker' => $workerId,
    ]);
    exit(0);
}

file_put_contents($barrierFile, $workerId, FILE_APPEND | LOCK_EX);

$deadline = microtime(true) + 5.0;
$barrierReached = false;

while (microtime(true) < $deadline) {
    $contents = (string) @file_get_contents($barrierFile);

    if (str_contains($contents, 'A') && str_contains($contents, 'B')) {
        $barrierReached = true;
        break;
    }

    usleep(5000);
}

if (! $barrierReached) {
    echo json_encode([
        'result' => 'barrier_timeout',
        'database' => $database,
        'barrier_reached' => false,
        'worker' => $workerId,
    ]);
    exit(0);
}

try {
    $service = $app->make(App\Services\StockService::class);
    $service->decrementForSale(
        (int) $productId,
        1,
        (int) $transactionId,
        (int) $userId,
        'Concurrency test',
    );

    echo json_encode([
        'result' => 'ok',
        'database' => $database,
        'barrier_reached' => true,
        'worker' => $workerId,
    ]);
} catch (DomainException $exception) {
    echo json_encode([
        'result' => 'insufficient',
        'database' => $database,
        'barrier_reached' => true,
        'worker' => $workerId,
        'message' => $exception->getMessage(),
    ]);
} catch (Throwable $exception) {
    echo json_encode([
        'result' => 'error',
        'database' => $database,
        'barrier_reached' => true,
        'worker' => $workerId,
        'message' => $exception->getMessage(),
    ]);
}
PHP;

        $scriptPath = sys_get_temp_dir() . '/pos_stock_concurrency_worker_' . uniqid() . '.php';
        $barrierPath = sys_get_temp_dir() . '/pos_stock_concurrency_barrier_' . uniqid() . '.txt';

        $processA = null;
        $processB = null;
        $pipesA = [];
        $pipesB = [];

        try {
            if (file_put_contents($scriptPath, "<?php\n" . $workerScript) === false) {
                throw new RuntimeException('Unable to write the concurrency worker script.');
            }

            if (file_put_contents($barrierPath, '') === false) {
                throw new RuntimeException('Unable to create the concurrency barrier file.');
            }

            $basePath = base_path();
            $descriptors = [
                0 => ['pipe', 'r'],
                1 => ['pipe', 'w'],
                2 => ['pipe', 'w'],
            ];

            $commandA = $this->buildWorkerCommand($scriptPath, 'A', $workerAArgs, $barrierPath, $basePath);
            $commandB = $this->buildWorkerCommand($scriptPath, 'B', $workerBArgs, $barrierPath, $basePath);

            $processA = proc_open($commandA, $descriptors, $pipesA, $basePath);

            if (! is_resource($processA)) {
                throw new RuntimeException('Unable to start concurrency worker A.');
            }

            $processB = proc_open($commandB, $descriptors, $pipesB, $basePath);

            if (! is_resource($processB)) {
                throw new RuntimeException('Unable to start concurrency worker B.');
            }

            $resultA = $this->readWorkerOutput($processA, $pipesA, 'A');
            $resultB = $this->readWorkerOutput($processB, $pipesB, 'B');
        } finally {
            $this->terminateAndClose($processA, $pipesA);
            $this->terminateAndClose($processB, $pipesB);

            @unlink($scriptPath);
            @unlink($barrierPath);
        }

        return [$resultA, $resultB];
    }

    private function buildWorkerCommand(
        string $scriptPath,
        string $workerId,
        array $workerArgs,
        string $barrierPath,
        string $basePath,
    ): string {
        return sprintf(
            'php %s %s %d %d %d %s %s',
            escapeshellarg($scriptPath),
            escapeshellarg($workerId),
            $workerArgs[0],
            $workerArgs[1],
            $workerArgs[2],
            escapeshellarg($barrierPath),
            escapeshellarg($basePath),
        );
    }

    /**
     * Read a worker's output without blocking indefinitely. The pipe streams are
     * non-blocking; a worker that exceeds the deadline is terminated.
     */
    private function readWorkerOutput($process, array $pipes, string $worker, float $timeoutSeconds = 15.0): array
    {
        if (isset($pipes[0]) && is_resource($pipes[0])) {
            fclose($pipes[0]);
        }

        if (! isset($pipes[1], $pipes[2]) || ! is_resource($pipes[1]) || ! is_resource($pipes[2])) {
            return [
                'result' => 'error',
                'database' => null,
                'barrier_reached' => false,
                'worker' => $worker,
                'message' => 'Worker stdout/stderr pipes were not available.',
            ];
        }

        if (! stream_set_blocking($pipes[1], false) || ! stream_set_blocking($pipes[2], false)) {
            return [
                'result' => 'error',
                'database' => null,
                'barrier_reached' => false,
                'worker' => $worker,
                'message' => 'Unable to make worker stdout/stderr pipes non-blocking.',
            ];
        }

        $stdout = '';
        $stderr = '';
        $timedOut = false;
        $deadline = microtime(true) + $timeoutSeconds;

        while (true) {
            $stdout .= (string) stream_get_contents($pipes[1]);
            $stderr .= (string) stream_get_contents($pipes[2]);

            $status = proc_get_status($process);

            if (! ($status['running'] ?? false)) {
                break;
            }

            if (microtime(true) >= $deadline) {
                $timedOut = true;
                proc_terminate($process, 9);
                break;
            }

            usleep(10000);
        }

        // Drain any bytes that were buffered as the process exited or was killed.
        $stdout .= (string) stream_get_contents($pipes[1]);
        $stderr .= (string) stream_get_contents($pipes[2]);

        if ($timedOut) {
            return [
                'result' => 'worker_timeout',
                'database' => null,
                'barrier_reached' => false,
                'worker' => $worker,
                'message' => "Worker exceeded the {$timeoutSeconds} second completion timeout.",
                'raw' => $stdout,
                'err' => $stderr,
            ];
        }

        $decoded = json_decode($stdout, true);

        if (! is_array($decoded)) {
            return [
                'result' => 'error',
                'database' => null,
                'barrier_reached' => false,
                'worker' => $worker,
                'message' => 'Worker returned invalid JSON.',
                'raw' => $stdout,
                'err' => $stderr,
            ];
        }

        return $decoded;
    }

    /**
     * Ensure a worker is terminated and all of its pipes are closed even when a
     * prior step throws.
     */
    private function terminateAndClose($process, array $pipes): void
    {
        if (is_resource($process)) {
            $status = proc_get_status($process);

            if ($status['running'] ?? false) {
                proc_terminate($process, 9);
                usleep(100000);
            }
        }

        foreach ($pipes as $pipe) {
            if (is_resource($pipe)) {
                fclose($pipe);
            }
        }

        if (is_resource($process)) {
            proc_close($process);
        }
    }
}
