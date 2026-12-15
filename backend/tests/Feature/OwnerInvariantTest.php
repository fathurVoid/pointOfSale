<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\OwnerInvariantGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use LogicException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class OwnerInvariantTest extends TestCase
{
    use RefreshDatabase;

    public function test_guard_refuses_deactivating_the_last_active_owner(): void
    {
        $owner = $this->makeUser('owner');
        $guard = app(OwnerInvariantGuard::class);

        try {
            DB::transaction(function () use ($guard, $owner): void {
                $guard->lockAndAssertCanDeactivate($owner->id);
            });

            $this->fail('Expected the last active Owner to be protected.');
        } catch (HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
            $this->assertSame(
                'Operasi ini akan menghilangkan Owner aktif terakhir.',
                $exception->getMessage(),
            );
        }

        $this->assertTrue($owner->fresh()->is_active);
    }

    public function test_guard_refuses_demoting_the_last_active_owner(): void
    {
        $owner = $this->makeUser('owner');
        $guard = app(OwnerInvariantGuard::class);

        try {
            DB::transaction(function () use ($guard, $owner): void {
                $guard->lockAndAssertCanChange($owner->id, 'cashier', true);
            });

            $this->fail('Expected the last active Owner to be protected.');
        } catch (HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $owner->refresh();
        $this->assertSame('owner', $owner->role);
        $this->assertTrue($owner->is_active);
    }

    public function test_guard_allows_deactivation_when_another_active_owner_exists(): void
    {
        $owner = $this->makeUser('owner');
        $otherOwner = $this->makeUser('owner');
        $guard = app(OwnerInvariantGuard::class);

        DB::transaction(function () use ($guard, $owner): void {
            $lockedOwner = $guard->lockAndAssertCanDeactivate($owner->id);
            $lockedOwner->is_active = false;
            $lockedOwner->save();
        });

        $this->assertFalse($owner->fresh()->is_active);
        $this->assertTrue($otherOwner->fresh()->is_active);
        $this->assertSame(1, $this->activeOwnerCount());
    }

    public function test_guard_allows_demotion_when_another_active_owner_exists(): void
    {
        $owner = $this->makeUser('owner');
        $otherOwner = $this->makeUser('owner');
        $guard = app(OwnerInvariantGuard::class);

        DB::transaction(function () use ($guard, $owner): void {
            $lockedOwner = $guard->lockAndAssertCanChange($owner->id, 'cashier', true);
            $lockedOwner->role = 'cashier';
            $lockedOwner->save();
        });

        $this->assertSame('cashier', $owner->fresh()->role);
        $this->assertTrue($otherOwner->fresh()->is_active);
        $this->assertSame(1, $this->activeOwnerCount());
    }

    public function test_guard_does_not_block_cashier_state_changes(): void
    {
        $cashier = $this->makeUser('cashier');
        $guard = app(OwnerInvariantGuard::class);

        DB::transaction(function () use ($guard, $cashier): void {
            $lockedCashier = $guard->lockAndAssertCanChange($cashier->id, 'cashier', false);
            $lockedCashier->is_active = false;
            $lockedCashier->save();
        });

        $this->assertFalse($cashier->fresh()->is_active);
    }

    public function test_guard_allows_deactivating_an_inactive_owner(): void
    {
        $activeOwner = $this->makeUser('owner');
        $inactiveOwner = $this->makeUser('owner', false);
        $guard = app(OwnerInvariantGuard::class);

        DB::transaction(function () use ($guard, $inactiveOwner): void {
            $lockedOwner = $guard->lockAndAssertCanDeactivate($inactiveOwner->id);
            $lockedOwner->role = 'cashier';
            $lockedOwner->save();
        });

        $this->assertSame('cashier', $inactiveOwner->fresh()->role);
        $this->assertTrue($activeOwner->fresh()->is_active);
        $this->assertSame(1, $this->activeOwnerCount());
    }

    public function test_guard_accepts_read_committed_isolation_on_postgresql(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Isolation level enforcement applies only to PostgreSQL.');
        }

        $owner = $this->makeUser('owner');
        $otherOwner = $this->makeUser('owner');
        $guard = app(OwnerInvariantGuard::class);

        DB::transaction(function () use ($guard, $owner): void {
            $isolation = strtolower(trim((string) DB::scalar(
                "SELECT current_setting('transaction_isolation')"
            )));

            $this->assertSame('read committed', $isolation);

            $lockedOwner = $guard->lockAndAssertCanDeactivate($owner->id);
            $lockedOwner->is_active = false;
            $lockedOwner->save();
        });

        $this->assertFalse($owner->fresh()->is_active);
        $this->assertTrue($otherOwner->fresh()->is_active);
        $this->assertSame(1, $this->activeOwnerCount());
    }

    public function test_guard_rejects_unsupported_isolation_level_before_any_owner_change(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Isolation level enforcement applies only to PostgreSQL.');
        }

        $owner = $this->makeUser('owner');
        $otherOwner = $this->makeUser('owner');

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            DB::beginTransaction();
            DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');

            $isolation = strtolower(trim((string) DB::scalar(
                "SELECT current_setting('transaction_isolation')"
            )));
            $this->assertSame('repeatable read', $isolation);

            try {
                app(OwnerInvariantGuard::class)->lockAndAssertCanDeactivate($owner->id);
                $this->fail('Expected a non-READ COMMITTED isolation level to be rejected.');
            } catch (LogicException $exception) {
                $this->assertStringContainsString('READ COMMITTED', $exception->getMessage());
                $this->assertStringContainsString('repeatable read', $exception->getMessage());
            }

            $this->assertTrue($owner->fresh()->is_active);
            $this->assertTrue($otherOwner->fresh()->is_active);
            $this->assertSame(2, $this->activeOwnerCount());
            DB::rollBack();
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            DB::table('users')->whereIn('id', [$owner->id, $otherOwner->id])->delete();
            DB::beginTransaction();
        }
    }

    public function test_guard_requires_an_active_transaction(): void
    {
        $owner = $this->makeUser('owner');

        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            try {
                app(OwnerInvariantGuard::class)->lockAndAssertCanDeactivate($owner->id);
                $this->fail('Expected the guard to require an active transaction.');
            } catch (LogicException $exception) {
                $this->assertStringContainsString('inside a database transaction', $exception->getMessage());
            }
        } finally {
            DB::table('users')->where('id', $owner->id)->delete();
            DB::beginTransaction();
        }
    }

    private function makeUser(string $role, bool $isActive = true): User
    {
        return User::factory()->create([
            'name' => ucfirst($role).' '.substr(uniqid(), -5),
            'email' => $role.'.'.uniqid().'@example.test',
            'password' => 'Password12345',
            'role' => $role,
            'is_active' => $isActive,
        ]);
    }

    private function activeOwnerCount(): int
    {
        return User::where('role', 'owner')->where('is_active', true)->count();
    }
}
