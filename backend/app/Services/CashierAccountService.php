<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\ActivityAction;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use LogicException;

class CashierAccountService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    public function listCashiers(): Collection
    {
        return User::query()
            ->where('role', 'cashier')
            ->orderBy('name')
            ->orderBy('id')
            ->get();
    }

    public function create(array $attributes, ?User $actor = null): User
    {
        $connection = $this->userConnectionName();

        return DB::connection($connection)->transaction(function () use ($attributes, $actor, $connection) {
            $user = new User;
            $user->name = trim((string) $attributes['name']);
            $user->email = strtolower(trim((string) $attributes['email']));
            $user->password = $attributes['password'];
            $user->role = 'cashier';
            $user->is_active = true;

            try {
                $user->save();
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages([
                    'email' => ['Email sudah digunakan.'],
                ]);
            }

            $this->activityLogger->record(
                ActivityAction::CASHIER_CREATED,
                $actor,
                ActivityLog::TARGET_USER,
                (int) $user->getKey(),
                [
                    'email' => $user->email,
                    'role' => $user->role,
                    'is_active' => (bool) $user->is_active,
                ],
                $connection,
            );

            return $user;
        });
    }

    public function deactivate(User $cashier, ?User $actor = null): User
    {
        return $this->changeActiveState($cashier, false, $actor);
    }

    public function reactivate(User $cashier, ?User $actor = null): User
    {
        return $this->changeActiveState($cashier, true, $actor);
    }

    public function resetPassword(User $cashier, string $password, ?User $actor = null): User
    {
        return $this->transactionForCashier($cashier, function (User $lockedCashier) use ($password, $actor) {
            $sessionConnection = $this->sessionConnectionForAtomicInvalidation();

            $lockedCashier->password = $password;
            $lockedCashier->save();

            $this->deleteSessions($lockedCashier, $sessionConnection);

            $this->activityLogger->record(
                ActivityAction::CASHIER_PASSWORD_RESET,
                $actor,
                ActivityLog::TARGET_USER,
                (int) $lockedCashier->getKey(),
                ['sessions_revoked' => $sessionConnection !== null],
                $this->userConnectionName(),
            );

            return $lockedCashier;
        });
    }

    private function changeActiveState(User $cashier, bool $active, ?User $actor = null): User
    {
        return $this->transactionForCashier($cashier, function (User $lockedCashier) use ($active, $actor) {
            if ($lockedCashier->is_active === $active) {
                abort(422, $active ? 'Akun kasir sudah aktif.' : 'Akun kasir sudah nonaktif.');
            }

            $sessionConnection = $active ? null : $this->sessionConnectionForAtomicInvalidation();
            $before = (bool) $lockedCashier->is_active;

            $lockedCashier->is_active = $active;
            $lockedCashier->save();

            if (! $active) {
                $this->deleteSessions($lockedCashier, $sessionConnection);
            }

            $metadata = [
                'is_active' => [
                    'before' => $before,
                    'after' => $active,
                ],
            ];

            if (! $active) {
                $metadata['sessions_revoked'] = $sessionConnection !== null;
            }

            $this->activityLogger->record(
                $active ? ActivityAction::CASHIER_REACTIVATED : ActivityAction::CASHIER_DEACTIVATED,
                $actor,
                ActivityLog::TARGET_USER,
                (int) $lockedCashier->getKey(),
                $metadata,
                $this->userConnectionName(),
            );

            return $lockedCashier;
        });
    }

    private function transactionForCashier(User $cashier, Closure $callback): User
    {
        $connection = $this->userConnectionName();

        return DB::connection($connection)->transaction(function () use ($cashier, $callback) {
            $lockedCashier = User::query()
                ->whereKey($cashier->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertCashier($lockedCashier);

            return $callback($lockedCashier);
        });
    }

    private function assertCashier(User $user): void
    {
        if ($user->role !== 'cashier') {
            abort(422, 'Hanya akun kasir yang dapat dikelola melalui endpoint ini.');
        }
    }

    /**
     * Return the session connection name when database sessions can be deleted
     * in the same transaction as the user change.
     *
     * Returns null for non-database session drivers, which have no persisted
     * database rows to revoke here. If SESSION_CONNECTION points to a different
     * connection, the operation is refused before any account change so
     * atomicity is never silently claimed.
     */
    private function sessionConnectionForAtomicInvalidation(): ?string
    {
        if (config('session.driver') !== 'database') {
            return null;
        }

        $userConnection = $this->userConnectionName();
        $sessionConnection = config('session.connection') ?: DB::getDefaultConnection();

        if ($sessionConnection !== $userConnection) {
            throw new LogicException(
                'Atomic session invalidation requires SESSION_CONNECTION to match the User model database connection.'
            );
        }

        return $sessionConnection;
    }

    private function deleteSessions(User $user, ?string $connection): void
    {
        if ($connection === null) {
            return;
        }

        DB::connection($connection)
            ->table(config('session.table', 'sessions'))
            ->where('user_id', $user->getKey())
            ->delete();
    }

    private function userConnectionName(): string
    {
        return (new User)->getConnectionName() ?: DB::getDefaultConnection();
    }
}
