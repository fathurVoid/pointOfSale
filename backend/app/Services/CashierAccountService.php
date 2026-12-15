<?php

namespace App\Services;

use App\Models\User;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use LogicException;

class CashierAccountService
{
    public function listCashiers(): Collection
    {
        return User::query()
            ->where('role', 'cashier')
            ->orderBy('name')
            ->orderBy('id')
            ->get();
    }

    public function create(array $attributes): User
    {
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

        return $user;
    }

    public function deactivate(User $cashier): User
    {
        return $this->changeActiveState($cashier, false);
    }

    public function reactivate(User $cashier): User
    {
        return $this->changeActiveState($cashier, true);
    }

    public function resetPassword(User $cashier, string $password): User
    {
        return $this->transactionForCashier($cashier, function (User $lockedCashier) use ($password) {
            $sessionConnection = $this->sessionConnectionForAtomicInvalidation();

            $lockedCashier->password = $password;
            $lockedCashier->save();

            $this->deleteSessions($lockedCashier, $sessionConnection);

            return $lockedCashier;
        });
    }

    private function changeActiveState(User $cashier, bool $active): User
    {
        return $this->transactionForCashier($cashier, function (User $lockedCashier) use ($active) {
            if ($lockedCashier->is_active === $active) {
                abort(422, $active ? 'Akun kasir sudah aktif.' : 'Akun kasir sudah nonaktif.');
            }

            $sessionConnection = $active ? null : $this->sessionConnectionForAtomicInvalidation();

            $lockedCashier->is_active = $active;
            $lockedCashier->save();

            if (! $active) {
                $this->deleteSessions($lockedCashier, $sessionConnection);
            }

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
