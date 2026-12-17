<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\OwnerInvariantGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class OwnerInvariantConcurrencyTest extends TestCase
{
    use RefreshDatabase {
        refreshDatabase as private refreshDatabaseTrait;
    }

    public function refreshDatabase()
    {
        $this->requireIsolatedPostgresDatabase();

        $this->refreshDatabaseTrait();
    }

    public function test_concurrent_owner_deactivations_keep_one_active_owner(): void
    {
        $this->requireIsolatedPostgresDatabase();

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            $ownerA = User::factory()->create([
                'name' => 'Owner Konkurensi A',
                'email' => 'owner.concurrency.a.'.uniqid().'@example.test',
                'password' => 'Password12345',
                'role' => 'owner',
                'is_active' => true,
            ]);
            $ownerB = User::factory()->create([
                'name' => 'Owner Konkurensi B',
                'email' => 'owner.concurrency.b.'.uniqid().'@example.test',
                'password' => 'Password12345',
                'role' => 'owner',
                'is_active' => true,
            ]);

            [$resultA, $resultB] = $this->runLockContentionScenario($ownerA->id, $ownerB->id);

            $this->assertSame('ok', $resultA['result'] ?? null, json_encode($resultA));
            $this->assertSame('validation_error', $resultB['result'] ?? null, json_encode($resultB));
            $this->assertSame(422, $resultB['status'] ?? null, json_encode($resultB));
            $this->assertStringContainsString(
                'Owner aktif terakhir',
                (string) ($resultB['message'] ?? ''),
            );

            $this->assertFalse($ownerA->fresh()->is_active);
            $this->assertTrue($ownerB->fresh()->is_active);
            $this->assertSame(1, User::where('role', 'owner')->where('is_active', true)->count());
            $this->assertSame(1, User::where('role', 'owner')->where('is_active', false)->count());
        } finally {
            DB::statement('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
            DB::beginTransaction();
        }
    }

    /**
     * Prove advisory-lock contention before allowing either worker to finish:
     *
     * 1. Worker A starts a transaction, acquires the guard advisory lock, and
     *    signals the parent while keeping the transaction open.
     * 2. The parent confirms A owns a granted advisory lock for the guard key.
     * 3. Worker B starts an independent transaction and attempts the same
     *    guarded operation.
     * 4. The parent observes B's ungranted advisory lock row and its Lock/
     *    advisory wait event before releasing A.
     * 5. A commits, B acquires the lock, re-reads the active Owner count, and
     *    aborts with 422.
     *
     * Without the advisory lock, step 4 can never be observed and the test
     * fails instead of passing on a lucky scheduling order.
     *
     * @return array{0: array<string, mixed>, 1: array<string, mixed>}
     */
    private function runLockContentionScenario(int $ownerAId, int $ownerBId): array
    {
        $token = bin2hex(random_bytes(8));
        $applicationA = 'pos_owner_guard_'.$token.'_A';
        $applicationB = 'pos_owner_guard_'.$token.'_B';
        $tempDirectory = sys_get_temp_dir();
        $scriptPath = $tempDirectory.DIRECTORY_SEPARATOR.'pos_owner_guard_worker_'.$token.'.php';
        $lockHeldPath = $tempDirectory.DIRECTORY_SEPARATOR.'pos_owner_guard_lock_held_'.$token.'.json';
        $releasePath = $tempDirectory.DIRECTORY_SEPARATOR.'pos_owner_guard_release_'.$token.'.json';
        $attemptPath = $tempDirectory.DIRECTORY_SEPARATOR.'pos_owner_guard_attempt_'.$token.'.json';
        $basePath = base_path();

        $processA = null;
        $processB = null;
        $pipesA = [];
        $pipesB = [];

        try {
            if (file_put_contents($scriptPath, "<?php\n".$this->workerScript()) === false) {
                throw new RuntimeException('Unable to write owner concurrency worker script.');
            }

            [$processA, $pipesA] = $this->startWorker(
                $scriptPath,
                'A',
                $ownerAId,
                $token,
                $lockHeldPath,
                $releasePath,
                $attemptPath,
                $basePath,
            );

            $this->waitForWorkerFile(
                $processA,
                $pipesA,
                $lockHeldPath,
                'Worker A did not signal that it acquired the Owner guard advisory lock.',
                45.0,
            );

            $this->waitUntil(
                fn (): bool => $this->advisoryLockRows($applicationA, true) !== [],
                15.0,
                'PostgreSQL did not report a granted advisory lock for Worker A.',
            );

            $grantedLockA = $this->advisoryLockRows($applicationA, true);
            $this->assertCount(1, $grantedLockA, 'Expected exactly one granted advisory lock for Worker A.');
            $this->assertSame('true', $grantedLockA[0]->granted_text);
            $this->assertSame($applicationA, $grantedLockA[0]->application_name);

            [$processB, $pipesB] = $this->startWorker(
                $scriptPath,
                'B',
                $ownerBId,
                $token,
                $lockHeldPath,
                $releasePath,
                $attemptPath,
                $basePath,
            );

            $this->waitForWorkerFile(
                $processB,
                $pipesB,
                $attemptPath,
                'Worker B did not start its guarded transaction.',
                45.0,
            );

            $this->waitUntil(
                fn (): bool => $this->advisoryLockRows($applicationB, false) !== [],
                20.0,
                'Worker B was never observed waiting for the Owner guard advisory lock.',
            );

            $waitingLockB = $this->advisoryLockRows($applicationB, false);
            $this->assertCount(1, $waitingLockB, 'Expected exactly one ungranted advisory lock for Worker B.');
            $this->assertSame('false', $waitingLockB[0]->granted_text);
            $this->assertSame($applicationB, $waitingLockB[0]->application_name);
            $this->assertSame('Lock', $waitingLockB[0]->wait_event_type);
            $this->assertSame('advisory', $waitingLockB[0]->wait_event);
            $this->assertNotSame($grantedLockA[0]->pid, $waitingLockB[0]->pid);

            if (file_put_contents($releasePath, 'release') === false) {
                throw new RuntimeException('Unable to release owner concurrency Worker A.');
            }

            $resultA = $this->readWorkerOutput($processA, $pipesA, 'A');
            $resultB = $this->readWorkerOutput($processB, $pipesB, 'B');
        } finally {
            // Always let a waiting Worker A exit, even when an assertion above
            // failed before the explicit release.
            @file_put_contents($releasePath, 'release');

            foreach ([[$processA, $pipesA], [$processB, $pipesB]] as [$process, $pipes]) {
                if (is_resource($process)) {
                    $status = proc_get_status($process);
                    if ($status['running'] ?? false) {
                        proc_terminate($process, 9);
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

            @unlink($scriptPath);
            @unlink($lockHeldPath);
            @unlink($releasePath);
            @unlink($attemptPath);
        }

        return [$resultA, $resultB];
    }

    /**
     * @return array{0: resource, 1: array<int, resource>}
     */
    private function startWorker(
        string $scriptPath,
        string $mode,
        int $userId,
        string $token,
        string $lockHeldPath,
        string $releasePath,
        string $attemptPath,
        string $basePath,
    ): array {
        $command = sprintf(
            '%s %s %s %d %s %s %s %s %s',
            escapeshellarg(PHP_BINARY),
            escapeshellarg($scriptPath),
            escapeshellarg($mode),
            $userId,
            escapeshellarg($token),
            escapeshellarg($lockHeldPath),
            escapeshellarg($releasePath),
            escapeshellarg($attemptPath),
            escapeshellarg($basePath),
        );

        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $pipes = [];
        $process = proc_open($command, $descriptors, $pipes, $basePath);

        if (! is_resource($process)) {
            throw new RuntimeException('Unable to start owner concurrency worker process.');
        }

        return [$process, $pipes];
    }

    /**
     * @return list<object>
     */
    private function advisoryLockRows(string $applicationName, bool $granted): array
    {
        $grantedClause = $granted ? 'true' : 'false';

        return DB::select(
            "SELECT l.pid,
                    l.granted::text AS granted_text,
                    a.application_name,
                    a.wait_event_type,
                    a.wait_event
             FROM pg_locks l
             INNER JOIN pg_stat_activity a ON a.pid = l.pid
             WHERE l.locktype = 'advisory'
               AND (l.classid::bigint) = 0
               AND (l.objid::bigint) = ?
               AND l.objsubid = 1
               AND l.granted = {$grantedClause}
               AND l.database = (SELECT oid FROM pg_database WHERE datname = current_database())
               AND a.application_name = ?",
            [OwnerInvariantGuard::ADVISORY_LOCK_KEY, $applicationName],
        );
    }

    private function waitForWorkerFile(
        $process,
        array $pipes,
        string $path,
        string $failureMessage,
        float $timeoutSeconds,
    ): void {
        if (isset($pipes[1]) && is_resource($pipes[1])) {
            stream_set_blocking($pipes[1], false);
        }
        if (isset($pipes[2]) && is_resource($pipes[2])) {
            stream_set_blocking($pipes[2], false);
        }

        $deadline = microtime(true) + $timeoutSeconds;

        do {
            if (is_file($path)) {
                return;
            }

            $status = proc_get_status($process);
            if (! ($status['running'] ?? false)) {
                $output = $this->readWorkerOutput($process, $pipes, 'early-exit', 2.0);
                $this->fail($failureMessage.' Worker exited before signalling: '.json_encode($output));
            }

            usleep(20000);
        } while (microtime(true) < $deadline);

        $stdout = isset($pipes[1]) && is_resource($pipes[1]) ? (string) stream_get_contents($pipes[1]) : '';
        $stderr = isset($pipes[2]) && is_resource($pipes[2]) ? (string) stream_get_contents($pipes[2]) : '';

        $this->fail(
            $failureMessage.' Bounded wait: '.$timeoutSeconds.' seconds. Status: '
            .json_encode(proc_get_status($process)).' stdout: '.$stdout.' stderr: '.$stderr
        );
    }

    private function waitUntil(callable $condition, float $timeoutSeconds, string $failureMessage): void
    {
        $deadline = microtime(true) + $timeoutSeconds;

        do {
            if ($condition()) {
                return;
            }

            usleep(20000);
        } while (microtime(true) < $deadline);

        $this->fail($failureMessage.' Bounded wait: '.$timeoutSeconds.' seconds.');
    }

    private function requireIsolatedPostgresDatabase(): void
    {
        if (app()->environment('production')) {
            $this->markTestSkipped('Owner invariant concurrency test must not run in production.');
        }

        $driver = DB::getDriverName();

        if ($driver !== 'pgsql') {
            $this->markTestSkipped("Owner invariant concurrency test requires PostgreSQL; current driver: {$driver}.");
        }

        $database = DB::connection()->getDatabaseName();

        if ($database !== 'pos_test') {
            $this->markTestSkipped("Owner invariant concurrency test only runs against pos_test; current database: {$database}.");
        }
    }

    private function workerScript(): string
    {
        return <<<'PHP'
$mode = $argv[1];
$userId = (int) $argv[2];
$token = $argv[3];
$lockHeldFile = $argv[4];
$releaseFile = $argv[5];
$attemptFile = $argv[6];
$baseDir = $argv[7];

require $baseDir.'/vendor/autoload.php';
$app = require $baseDir.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$applicationName = 'pos_owner_guard_'.$token.'_'.$mode;
$database = Illuminate\Support\Facades\DB::connection()->getDatabaseName();

if ($database !== 'pos_test') {
    echo json_encode([
        'result' => 'unsafe_db',
        'worker' => $mode,
        'database' => $database,
        'application_name' => $applicationName,
    ]);
    exit(0);
}

Illuminate\Support\Facades\DB::select('select set_config(?, ?, false)', ['application_name', $applicationName]);
$pid = (int) Illuminate\Support\Facades\DB::selectOne('select pg_backend_pid() as pid')->pid;

$respond = function (array $payload) use ($mode, $pid, $applicationName, $database): void {
    echo json_encode(array_merge([
        'worker' => $mode,
        'pid' => $pid,
        'application_name' => $applicationName,
        'database' => $database,
    ], $payload));
};

if ($mode === 'A') {
    try {
        Illuminate\Support\Facades\DB::beginTransaction();
        $guard = $app->make(App\Services\OwnerInvariantGuard::class);
        $owner = $guard->lockAndAssertCanDeactivate($userId);

        file_put_contents($lockHeldFile, json_encode([
            'pid' => $pid,
            'application_name' => $applicationName,
        ]));

        $deadline = microtime(true) + 120.0;
        while (! is_file($releaseFile)) {
            if (microtime(true) >= $deadline) {
                Illuminate\Support\Facades\DB::rollBack();
                $respond(['result' => 'release_timeout']);
                exit(0);
            }
            usleep(10000);
        }

        $owner->is_active = false;
        $owner->save();
        Illuminate\Support\Facades\DB::commit();
        $respond(['result' => 'ok']);
    } catch (Throwable $e) {
        if (Illuminate\Support\Facades\DB::transactionLevel() > 0) {
            Illuminate\Support\Facades\DB::rollBack();
        }
        $respond(['result' => 'error', 'exception' => get_class($e), 'message' => $e->getMessage()]);
    }

    exit(0);
}

if ($mode === 'B') {
    try {
        file_put_contents($attemptFile, json_encode([
            'pid' => $pid,
            'application_name' => $applicationName,
        ]));

        Illuminate\Support\Facades\DB::transaction(function () use ($app, $userId) {
            $guard = $app->make(App\Services\OwnerInvariantGuard::class);
            $owner = $guard->lockAndAssertCanDeactivate($userId);
            $owner->is_active = false;
            $owner->save();
        });

        $respond(['result' => 'ok']);
    } catch (Symfony\Component\HttpKernel\Exception\HttpException $e) {
        $respond([
            'result' => 'validation_error',
            'status' => $e->getStatusCode(),
            'message' => $e->getMessage(),
        ]);
    } catch (Throwable $e) {
        $respond(['result' => 'error', 'exception' => get_class($e), 'message' => $e->getMessage()]);
    }

    exit(0);
}

$respond(['result' => 'unknown_mode']);
PHP;
    }

    private function readWorkerOutput($process, array $pipes, string $worker, float $timeoutSeconds = 30.0): array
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
            'worker' => $worker,
            'raw' => $stdout,
            'err' => $stderr,
        ];
    }
}
