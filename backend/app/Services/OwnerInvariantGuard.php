<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use LogicException;

class OwnerInvariantGuard
{
    /**
     * Fixed PostgreSQL transaction-scoped advisory lock key for Owner state changes.
     *
     * This key must remain stable and must not be reused for unrelated domains.
     * PostgreSQL releases the lock automatically when the transaction ends.
     */
    public const ADVISORY_LOCK_KEY = 2026121401;

    /**
     * Lock the target user and ensure deactivating or demoting them would not
     * remove the last active Owner.
     *
     * Contract for callers:
     *
     * 1. Start the database transaction before calling this method.
     * 2. Pass the final role/status values that will actually be persisted.
     * 3. Persist those exact values on the returned locked model inside the
     *    same transaction.
     * 4. Do not replace the change with a bulk update or direct SQL that
     *    bypasses this guard.
     *
     * On PostgreSQL the transaction must run at READ COMMITTED isolation; the
     * guard rejects any other level before acquiring the advisory lock.
     */
    public function lockAndAssertCanDeactivate(int $userId): User
    {
        return $this->lockAndAssertCanChange($userId, 'cashier', false);
    }

    /**
     * Lock the target user and validate an intended role/status change.
     *
     * Future Owner demotion, deactivation, or deletion MUST call this method
     * inside the same transaction that performs the change. The caller must
     * persist exactly $targetRole and $targetIsActive on the returned model
     * before committing, and must not bypass the guard with bulk updates or
     * direct SQL.
     *
     * The advisory lock is always acquired before the target row lock so that
     * all guarded Owner reductions serialize on the same lock. The active
     * Owner count is then evaluated after that serialization point.
     *
     * READ COMMITTED is required because the count must observe Owner changes
     * committed by the transaction that previously held the advisory lock. At
     * REPEATABLE READ or SERIALIZABLE the transaction snapshot could predate
     * that commit and the count could be stale. The guard therefore verifies
     * the actual isolation level of the active transaction on PostgreSQL and
     * refuses to continue otherwise.
     */
    public function lockAndAssertCanChange(int $userId, string $targetRole, bool $targetIsActive): User
    {
        $connection = $this->userConnection();

        $this->assertInsideTransaction($connection);
        $this->assertSupportedIsolationLevel($connection);
        $this->acquireAdvisoryLock($connection);

        $user = User::on($connection->getName())
            ->whereKey($userId)
            ->lockForUpdate()
            ->firstOrFail();

        $wasActiveOwner = $user->role === 'owner' && $user->is_active;
        $willBeActiveOwner = $targetRole === 'owner' && $targetIsActive;

        if ($wasActiveOwner && ! $willBeActiveOwner) {
            $activeOwnerCount = User::on($connection->getName())
                ->where('role', 'owner')
                ->where('is_active', true)
                ->count();

            if ($activeOwnerCount <= 1) {
                abort(422, 'Operasi ini akan menghilangkan Owner aktif terakhir.');
            }
        }

        return $user;
    }

    private function acquireAdvisoryLock(Connection $connection): void
    {
        if ($connection->getDriverName() === 'pgsql') {
            $connection->statement('SELECT pg_advisory_xact_lock(?)', [self::ADVISORY_LOCK_KEY]);
        }
    }

    /**
     * Verify the isolation level of the currently active transaction on the
     * same connection that owns the advisory lock and target row lock.
     *
     * PostgreSQL-specific SQL is only executed for the pgsql driver, so SQLite
     * keeps its sequential guard behavior without unsupported statements.
     */
    private function assertSupportedIsolationLevel(Connection $connection): void
    {
        if ($connection->getDriverName() !== 'pgsql') {
            return;
        }

        $isolation = strtolower(trim((string) $connection->scalar(
            "SELECT current_setting('transaction_isolation')",
            [],
            false,
        )));

        if ($isolation !== 'read committed') {
            throw new LogicException(sprintf(
                'OwnerInvariantGuard requires READ COMMITTED transaction isolation; current isolation level: %s.',
                $isolation === '' ? 'unknown' : $isolation,
            ));
        }
    }

    private function assertInsideTransaction(Connection $connection): void
    {
        if ($connection->transactionLevel() < 1) {
            throw new LogicException('OwnerInvariantGuard must be called inside a database transaction.');
        }
    }

    private function userConnection(): Connection
    {
        $name = (new User)->getConnectionName() ?: DB::getDefaultConnection();

        return DB::connection($name);
    }
}
