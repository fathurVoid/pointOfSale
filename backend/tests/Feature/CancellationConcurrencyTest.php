<?php

namespace Tests\Feature;

use App\Models\CancellationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class CancellationConcurrencyTest extends TestCase
{
    use RefreshDatabase {
        refreshDatabase as private refreshDatabaseTrait;
    }

    public function refreshDatabase()
    {
        $this->requireIsolatedPostgresDatabase();

        $this->refreshDatabaseTrait();
    }

    public function test_two_concurrent_approvals_restore_stock_exactly_once(): void
    {
        $this->requireIsolatedPostgresDatabase();

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
            $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);

            $category = Category::create(['name' => 'Konkurensi Batal ' . uniqid()]);
            $product = Product::create([
                'category_id' => $category->id,
                'name' => 'Produk Batal ' . uniqid(),
                'sku' => 'CANC-' . uniqid(),
                'cost_price' => '10000.00',
                'selling_price' => '18000.00',
                'stock_quantity' => 5,
                'unit' => 'pcs',
                'minimum_stock' => 0,
                'is_active' => true,
            ]);

            $transaction = Transaction::create([
                'transaction_number' => 'TRX-CANC-' . uniqid(),
                'user_id' => $cashier->id,
                'transaction_date' => now(),
                'total_amount' => '36000.00',
                'amount_received' => '50000.00',
                'change_amount' => '14000.00',
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'transaction_status' => 'completed',
            ]);

            TransactionItem::create([
                'transaction_id' => $transaction->id,
                'product_id' => $product->id,
                'quantity' => 2,
                'cost_price' => '10000.00',
                'selling_price' => '18000.00',
                'subtotal' => '36000.00',
            ]);

            $cancellation = CancellationRequest::create([
                'transaction_id' => $transaction->id,
                'requested_by' => $cashier->id,
                'reason' => 'Uji konkurensi approval ganda',
                'status' => CancellationRequest::STATUS_PENDING,
                'requested_at' => now(),
            ]);

            [$resultA, $resultB] = $this->runConcurrentWorkers(
                'approve',
                [$cancellation->id, $owner->id],
                'approve',
                [$cancellation->id, $owner->id],
            );

            $this->assertTrue($resultA['barrier_reached'] ?? false, json_encode($resultA));
            $this->assertTrue($resultB['barrier_reached'] ?? false, json_encode($resultB));

            $outcomes = [$resultA['result'] ?? null, $resultB['result'] ?? null];
            sort($outcomes);

            $this->assertSame(
                ['ok', 'validation_error'],
                $outcomes,
                'Expected one approval success and one already-processed validation error: ' . json_encode([$resultA, $resultB]),
            );

            $this->assertSame(7, $product->fresh()->stock_quantity);
            $this->assertSame('cancelled', $transaction->fresh()->transaction_status);
            $this->assertSame(1, StockMovement::where('transaction_id', $transaction->id)->where('movement_type', 'cancellation_return')->count());
        } finally {
            DB::statement('TRUNCATE TABLE cancellation_requests, stock_movements, transaction_items, transactions, products, categories, users RESTART IDENTITY CASCADE');
            DB::beginTransaction();
        }
    }

    public function test_concurrent_request_and_approve_do_not_deadlock(): void
    {
        $this->requireIsolatedPostgresDatabase();

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
            $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);

            $category = Category::create(['name' => 'Konkurensi Lock Order ' . uniqid()]);
            $product = Product::create([
                'category_id' => $category->id,
                'name' => 'Produk Lock ' . uniqid(),
                'sku' => 'LOCK-' . uniqid(),
                'cost_price' => '10000.00',
                'selling_price' => '18000.00',
                'stock_quantity' => 5,
                'unit' => 'pcs',
                'minimum_stock' => 0,
                'is_active' => true,
            ]);

            $transaction = Transaction::create([
                'transaction_number' => 'TRX-LOCK-' . uniqid(),
                'user_id' => $cashier->id,
                'transaction_date' => now(),
                'total_amount' => '18000.00',
                'amount_received' => '20000.00',
                'change_amount' => '2000.00',
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'transaction_status' => 'completed',
            ]);

            TransactionItem::create([
                'transaction_id' => $transaction->id,
                'product_id' => $product->id,
                'quantity' => 1,
                'cost_price' => '10000.00',
                'selling_price' => '18000.00',
                'subtotal' => '18000.00',
            ]);

            $cancellation = CancellationRequest::create([
                'transaction_id' => $transaction->id,
                'requested_by' => $cashier->id,
                'reason' => 'Permintaan awal pending',
                'status' => CancellationRequest::STATUS_PENDING,
                'requested_at' => now(),
            ]);

            [$resultA, $resultB] = $this->runConcurrentWorkers(
                'approve',
                [$cancellation->id, $owner->id],
                'request',
                [$transaction->id, $cashier->id],
            );

            $this->assertTrue($resultA['barrier_reached'] ?? false, json_encode($resultA));
            $this->assertTrue($resultB['barrier_reached'] ?? false, json_encode($resultB));

            $this->assertSame('ok', $resultA['result'] ?? null, json_encode($resultA));
            $this->assertSame('validation_error', $resultB['result'] ?? null, json_encode($resultB));
            $this->assertSame(6, $product->fresh()->stock_quantity);
            $this->assertSame('cancelled', $transaction->fresh()->transaction_status);
        } finally {
            DB::statement('TRUNCATE TABLE cancellation_requests, stock_movements, transaction_items, transactions, products, categories, users RESTART IDENTITY CASCADE');
            DB::beginTransaction();
        }
    }

    private function requireIsolatedPostgresDatabase(): void
    {
        if (app()->environment('production')) {
            $this->markTestSkipped('Cancellation concurrency test must not run in production.');
        }

        $driver = DB::getDriverName();

        if ($driver !== 'pgsql') {
            $this->markTestSkipped("Cancellation concurrency test requires PostgreSQL; current driver: {$driver}.");
        }

        $database = DB::connection()->getDatabaseName();

        if ($database !== 'pos_test') {
            $this->markTestSkipped("Cancellation concurrency test only runs against pos_test; current database: {$database}.");
        }
    }

    private function runConcurrentWorkers(string $modeA, array $argsA, string $modeB, array $argsB): array
    {
        $workerScript = <<<'PHP'
$baseDir = $argv[6];
require $baseDir . '/vendor/autoload.php';
$app = require $baseDir . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

[$workerId, $mode, $arg1, $arg2, $barrierFile] = array_slice($argv, 1, 5);

$database = Illuminate\Support\Facades\DB::connection()->getDatabaseName();
if ($database !== 'pos_test') {
    echo json_encode(['result' => 'unsafe_db', 'database' => $database, 'barrier_reached' => false, 'worker' => $workerId]);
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
    echo json_encode(['result' => 'barrier_timeout', 'database' => $database, 'barrier_reached' => false, 'worker' => $workerId]);
    exit(0);
}

try {
    $service = $app->make(App\Services\CancellationService::class);
    if ($mode === 'approve') {
        $req = App\Models\CancellationRequest::findOrFail((int) $arg1);
        $owner = App\Models\User::findOrFail((int) $arg2);
        $service->approve($req, $owner);
    } else {
        $tx = App\Models\Transaction::findOrFail((int) $arg1);
        $requester = App\Models\User::findOrFail((int) $arg2);
        $service->requestCancellation($tx, $requester, 'Permintaan bersamaan saat approve');
    }

    echo json_encode(['result' => 'ok', 'database' => $database, 'barrier_reached' => true, 'worker' => $workerId]);
} catch (Illuminate\Validation\ValidationException $e) {
    echo json_encode(['result' => 'validation_error', 'database' => $database, 'barrier_reached' => true, 'worker' => $workerId, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    echo json_encode(['result' => 'error', 'database' => $database, 'barrier_reached' => true, 'worker' => $workerId, 'message' => $e->getMessage()]);
}
PHP;

        $scriptPath = sys_get_temp_dir() . '/pos_cancel_conc_worker_' . uniqid() . '.php';
        $barrierPath = sys_get_temp_dir() . '/pos_cancel_conc_barrier_' . uniqid() . '.txt';
        $processA = null;
        $processB = null;
        $pipesA = [];
        $pipesB = [];

        try {
            if (file_put_contents($scriptPath, "<?php\n" . $workerScript) === false) {
                throw new RuntimeException('Unable to write worker script.');
            }
            if (file_put_contents($barrierPath, '') === false) {
                throw new RuntimeException('Unable to create barrier file.');
            }

            $basePath = base_path();
            $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
            $cmdA = sprintf('php %s %s %s %d %d %s %s', escapeshellarg($scriptPath), escapeshellarg('A'), escapeshellarg($modeA), $argsA[0], $argsA[1], escapeshellarg($barrierPath), escapeshellarg($basePath));
            $cmdB = sprintf('php %s %s %s %d %d %s %s', escapeshellarg($scriptPath), escapeshellarg('B'), escapeshellarg($modeB), $argsB[0], $argsB[1], escapeshellarg($barrierPath), escapeshellarg($basePath));

            $processA = proc_open($cmdA, $descriptors, $pipesA, $basePath);
            $processB = proc_open($cmdB, $descriptors, $pipesB, $basePath);

            if (! is_resource($processA) || ! is_resource($processB)) {
                throw new RuntimeException('Unable to start concurrency worker processes.');
            }

            $resultA = $this->readWorkerOutput($processA, $pipesA, 'A');
            $resultB = $this->readWorkerOutput($processB, $pipesB, 'B');
        } finally {
            foreach ([[$processA, $pipesA], [$processB, $pipesB]] as [$proc, $pipes]) {
                if (is_resource($proc)) {
                    $status = proc_get_status($proc);
                    if ($status['running'] ?? false) {
                        proc_terminate($proc, 9);
                    }
                }
                foreach ($pipes as $pipe) {
                    if (is_resource($pipe)) {
                        fclose($pipe);
                    }
                }
                if (is_resource($proc)) {
                    proc_close($proc);
                }
            }
            @unlink($scriptPath);
            @unlink($barrierPath);
        }

        return [$resultA, $resultB];
    }

    private function readWorkerOutput($process, array $pipes, string $worker, float $timeoutSeconds = 15.0): array
    {
        if (isset($pipes[0]) && is_resource($pipes[0])) {
            fclose($pipes[0]);
        }
        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        $stdout = '';
        $stderr = '';
        $deadline = microtime(true) + $timeoutSeconds;

        while (true) {
            $stdout .= (string) stream_get_contents($pipes[1]);
            $stderr .= (string) stream_get_contents($pipes[2]);
            $status = proc_get_status($process);
            if (! ($status['running'] ?? false) || microtime(true) >= $deadline) {
                break;
            }
            usleep(10000);
        }

        $stdout .= (string) stream_get_contents($pipes[1]);
        $stderr .= (string) stream_get_contents($pipes[2]);
        $decoded = json_decode($stdout, true);

        return is_array($decoded) ? $decoded : [
            'result' => 'error',
            'barrier_reached' => false,
            'worker' => $worker,
            'raw' => $stdout,
            'err' => $stderr,
        ];
    }
}
