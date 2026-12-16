<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\CashierAccountService;
use App\Support\ActivityAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class CashierActivityLoggingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Origin', 'http://localhost');
    }

    public function test_owner_create_cashier_writes_activity_without_secrets(): void
    {
        $owner = $this->makeUser('owner');
        $password = 'Password12345';

        $response = $this->actingAs($owner)
            ->postJson('/api/cashiers', [
                'name' => 'Kasir Baru',
                'email' => 'kasir.baru@example.test',
                'password' => $password,
                'password_confirmation' => $password,
            ])
            ->assertCreated();

        $cashierId = (int) $response->json('data.id');

        $log = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_CREATED)
            ->firstOrFail();

        $this->assertSame($owner->id, $log->actor_id);
        $this->assertSame(ActivityLog::TARGET_USER, $log->target_type);
        $this->assertSame($cashierId, $log->target_id);
        $this->assertSame([
            'email' => 'kasir.baru@example.test',
            'role' => 'cashier',
            'is_active' => true,
        ], $log->metadata);

        $encodedMetadata = json_encode($log->metadata);
        $this->assertStringNotContainsString($password, $encodedMetadata);
        $this->assertStringNotContainsString('password', $encodedMetadata);
    }

    public function test_failed_or_unauthorized_cashier_creation_does_not_create_activity(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $this->actingAs($cashier)
            ->postJson('/api/cashiers', [
                'name' => 'Unauthorized Cashier',
                'email' => 'unauthorized@example.test',
                'password' => 'Password12345',
                'password_confirmation' => 'Password12345',
            ])
            ->assertForbidden();

        $this->actingAs($owner)
            ->postJson('/api/cashiers', [
                'name' => 'Duplicate Cashier',
                'email' => $cashier->email,
                'password' => 'Password12345',
                'password_confirmation' => 'Password12345',
            ])
            ->assertUnprocessable();

        $this->actingAs($owner)
            ->postJson('/api/cashiers', [
                'name' => 'Invalid Cashier',
                'email' => 'invalid@example.test',
                'password' => 'short',
                'password_confirmation' => 'short',
            ])
            ->assertUnprocessable();

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_deactivate_and_reactivate_write_activity_and_revoke_sessions(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => null,
        ]);

        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $this->rememberSession($cashier, 'cashier-session-to-revoke');

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/deactivate")
            ->assertOk();

        $deactivateLog = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_DEACTIVATED)
            ->firstOrFail();

        $this->assertSame($owner->id, $deactivateLog->actor_id);
        $this->assertSame($cashier->id, $deactivateLog->target_id);
        $this->assertSame([
            'is_active' => ['before' => true, 'after' => false],
            'sessions_revoked' => true,
        ], $deactivateLog->metadata);
        $this->assertDatabaseMissing('sessions', ['id' => 'cashier-session-to-revoke']);

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/reactivate")
            ->assertOk();

        $reactivateLog = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_REACTIVATED)
            ->firstOrFail();

        $this->assertSame($owner->id, $reactivateLog->actor_id);
        $this->assertSame($cashier->id, $reactivateLog->target_id);
        $this->assertSame([
            'is_active' => ['before' => false, 'after' => true],
        ], $reactivateLog->metadata);

        $this->assertDatabaseCount('activity_logs', 2);
    }

    public function test_password_reset_writes_activity_without_password_data(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => null,
        ]);

        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier', true, 'OldPassword123');

        $this->rememberSession($cashier, 'password-reset-session');

        $this->actingAs($owner)
            ->putJson("/api/cashiers/{$cashier->id}/password", [
                'password' => 'NewPassword123',
                'password_confirmation' => 'NewPassword123',
            ])
            ->assertOk();

        $log = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_PASSWORD_RESET)
            ->firstOrFail();

        $this->assertSame($owner->id, $log->actor_id);
        $this->assertSame($cashier->id, $log->target_id);
        $this->assertSame(['sessions_revoked' => true], $log->metadata);

        $encodedMetadata = json_encode($log->metadata);
        $this->assertStringNotContainsString('OldPassword123', $encodedMetadata);
        $this->assertStringNotContainsString('NewPassword123', $encodedMetadata);
        $this->assertStringNotContainsString('password', $encodedMetadata);
        $this->assertDatabaseMissing('sessions', ['id' => 'password-reset-session']);
    }

    public function test_invalid_cashier_operations_do_not_create_activity(): void
    {
        $owner = $this->makeUser('owner');
        $activeCashier = $this->makeUser('cashier');
        $inactiveCashier = $this->makeUser('cashier', false);

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$inactiveCashier->id}/deactivate")
            ->assertUnprocessable();

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$activeCashier->id}/reactivate")
            ->assertUnprocessable();

        $this->actingAs($owner)
            ->putJson("/api/cashiers/{$owner->id}/password", [
                'password' => 'NewPassword123',
                'password_confirmation' => 'NewPassword123',
            ])
            ->assertUnprocessable();

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_activity_log_failure_rolls_back_cashier_mutations(): void
    {
        $this->mock(ActivityLogger::class, function ($mock) {
            $mock->shouldReceive('record')
                ->andThrow(new RuntimeException('Simulated activity log failure.'));
        });

        $owner = $this->makeUser('owner');

        $email = 'rollback.create@example.test';

        try {
            app(CashierAccountService::class)->create([
                'name' => 'Rollback Cashier',
                'email' => $email,
                'password' => 'Password12345',
            ], $owner);

            $this->fail('Cashier creation should roll back when activity logging fails.');
        } catch (RuntimeException) {
            // The simulated logging failure is intentional.
        }

        $this->assertDatabaseMissing('users', ['email' => $email]);

        $activeCashier = $this->makeUser('cashier');

        try {
            app(CashierAccountService::class)->deactivate($activeCashier, $owner);
            $this->fail('Cashier deactivation should roll back when activity logging fails.');
        } catch (RuntimeException) {
            // The simulated logging failure is intentional.
        }

        $this->assertTrue($activeCashier->fresh()->is_active);

        $inactiveCashier = $this->makeUser('cashier', false);

        try {
            app(CashierAccountService::class)->reactivate($inactiveCashier, $owner);
            $this->fail('Cashier reactivation should roll back when activity logging fails.');
        } catch (RuntimeException) {
            // The simulated logging failure is intentional.
        }

        $this->assertFalse($inactiveCashier->fresh()->is_active);

        $passwordCashier = $this->makeUser('cashier', true, 'OldPassword123');

        try {
            app(CashierAccountService::class)->resetPassword($passwordCashier, 'NewPassword123', $owner);
            $this->fail('Password reset should roll back when activity logging fails.');
        } catch (RuntimeException) {
            // The simulated logging failure is intentional.
        }

        $this->assertTrue(Hash::check('OldPassword123', $passwordCashier->fresh()->password));
        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_api_accepts_laravel_rfc_valid_emails_and_logs_activity_without_errors(): void
    {
        $owner = $this->makeUser('owner');
        $acceptedEmails = [
            'user@localhost',
            'user@example',
            'a@b',
            'user+tag@example.com',
            '"quoted"@example.com',
            'user@éxample.com',
            'user@[127.0.0.1]',
        ];

        foreach ($acceptedEmails as $index => $email) {
            $response = $this->actingAs($owner)
                ->postJson('/api/cashiers', [
                    'name' => 'RFC Cashier '.$index,
                    'email' => $email,
                    'password' => 'Password12345',
                    'password_confirmation' => 'Password12345',
                ]);

            $response->assertCreated()->assertJsonPath('data.email', $email);
            $this->assertDatabaseHas('users', [
                'email' => $email,
                'role' => 'cashier',
            ]);
        }

        $logs = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_CREATED)
            ->orderBy('id')
            ->get();

        $this->assertCount(count($acceptedEmails), $logs);

        foreach ($acceptedEmails as $index => $email) {
            $this->assertSame($owner->id, $logs[$index]->actor_id);
            $this->assertSame($email, $logs[$index]->metadata['email']);
        }
    }

    public function test_direct_service_calls_without_actor_remain_valid_and_log_null_actor(): void
    {
        $cashier = app(CashierAccountService::class)->create([
            'name' => 'Direct Cashier',
            'email' => 'direct.cashier@example.test',
            'password' => 'Password12345',
        ]);

        $log = ActivityLog::query()
            ->where('action', ActivityAction::CASHIER_CREATED)
            ->firstOrFail();

        $this->assertNull($log->actor_id);
        $this->assertSame($cashier->id, $log->target_id);
    }

    private function makeUser(string $role, bool $isActive = true, string $password = 'Password12345'): User
    {
        return User::factory()->create([
            'name' => ucfirst($role).' '.substr(uniqid(), -5),
            'email' => $role.'.'.uniqid().'@example.test',
            'password' => $password,
            'role' => $role,
            'is_active' => $isActive,
        ]);
    }

    private function rememberSession(User $user, string $sessionId): void
    {
        DB::table('sessions')->insert([
            'id' => $sessionId,
            'user_id' => $user->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'phpunit',
            'payload' => 'payload',
            'last_activity' => now()->timestamp,
        ]);
    }
}
