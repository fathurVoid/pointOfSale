<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\CashierAccountService;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use LogicException;
use Tests\TestCase;

class CashierManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Sanctum only starts the session middleware for first-party
        // (stateful) requests, matching the SPA login flow used here.
        $this->withHeader('Origin', 'http://localhost');
    }

    public function test_guests_cannot_access_cashier_management_endpoints(): void
    {
        $cashier = $this->makeUser('cashier');

        $this->getJson('/api/cashiers')->assertUnauthorized();
        $this->postJson('/api/cashiers', [])->assertUnauthorized();
        $this->patchJson("/api/cashiers/{$cashier->id}/deactivate")->assertUnauthorized();
        $this->patchJson("/api/cashiers/{$cashier->id}/reactivate")->assertUnauthorized();
        $this->putJson("/api/cashiers/{$cashier->id}/password", [])->assertUnauthorized();
    }

    public function test_cashiers_cannot_access_cashier_management_endpoints(): void
    {
        $cashier = $this->makeUser('cashier');
        $otherCashier = $this->makeUser('cashier');

        $this->actingAs($cashier)->getJson('/api/cashiers')->assertForbidden();
        $this->actingAs($cashier)->postJson('/api/cashiers', [])->assertForbidden();
        $this->actingAs($cashier)
            ->patchJson("/api/cashiers/{$otherCashier->id}/deactivate")
            ->assertForbidden();
        $this->actingAs($cashier)
            ->patchJson("/api/cashiers/{$otherCashier->id}/reactivate")
            ->assertForbidden();
        $this->actingAs($cashier)
            ->putJson("/api/cashiers/{$otherCashier->id}/password", [])
            ->assertForbidden();
    }

    public function test_inactive_owner_cannot_access_cashier_management_endpoints(): void
    {
        $inactiveOwner = $this->makeUser('owner', false);
        $cashier = $this->makeUser('cashier');

        $this->actingAs($inactiveOwner)->getJson('/api/cashiers')->assertForbidden();
        $this->actingAs($inactiveOwner)->postJson('/api/cashiers', [])->assertForbidden();
        $this->actingAs($inactiveOwner)
            ->patchJson("/api/cashiers/{$cashier->id}/deactivate")
            ->assertForbidden();
        $this->actingAs($inactiveOwner)
            ->patchJson("/api/cashiers/{$cashier->id}/reactivate")
            ->assertForbidden();
        $this->actingAs($inactiveOwner)
            ->putJson("/api/cashiers/{$cashier->id}/password", [])
            ->assertForbidden();
    }

    public function test_owner_can_create_cashier_with_server_assigned_role_and_status(): void
    {
        $owner = $this->makeUser('owner');

        $response = $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => '  Kasir Baru  ',
            'email' => '  KASIR.BARU@EXAMPLE.TEST  ',
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret123456',
            'role' => 'owner',
            'is_active' => false,
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Akun kasir berhasil dibuat.')
            ->assertJsonPath('data.name', 'Kasir Baru')
            ->assertJsonPath('data.email', 'kasir.baru@example.test')
            ->assertJsonPath('data.role', 'cashier')
            ->assertJsonPath('data.is_active', true);

        $data = $response->json('data');
        $this->assertArrayNotHasKey('password', $data);
        $this->assertArrayNotHasKey('remember_token', $data);
        $this->assertStringNotContainsString('$2y$', $response->getContent());

        $cashier = User::where('email', 'kasir.baru@example.test')->firstOrFail();
        $this->assertSame('cashier', $cashier->role);
        $this->assertTrue($cashier->is_active);
        $this->assertTrue(Hash::check('Secret123456', $cashier->password));
        $this->assertNotSame('Secret123456', $cashier->password);
    }

    public function test_duplicate_email_is_rejected_after_normalization(): void
    {
        $owner = $this->makeUser('owner');
        $existingCashier = $this->makeUser('cashier', true, 'duplicate@example.test');

        $response = $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => 'Kasir Duplikat',
            'email' => 'DUPLICATE@EXAMPLE.TEST',
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret123456',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame(1, User::where('email', 'duplicate@example.test')->count());
        $this->assertSame($existingCashier->id, User::where('email', 'duplicate@example.test')->value('id'));
    }

    public function test_duplicate_email_unique_violation_race_is_reported_as_validation_error(): void
    {
        $this->makeUser('cashier', true, 'race@example.test');

        // Production inserts are autocommit; the RefreshDatabase wrapper would
        // otherwise leave PostgreSQL in an aborted transaction after the unique
        // violation. Commit so this test mirrors the real request path.
        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            try {
                app(CashierAccountService::class)->create([
                    'name' => 'Kasir Race',
                    'email' => 'RACE@EXAMPLE.TEST',
                    'password' => 'Secret123456',
                ]);

                $this->fail('Expected the unique email constraint to reject the duplicate insert.');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('email', $exception->errors());
            }

            $this->assertSame(1, User::where('email', 'race@example.test')->count());
        } finally {
            DB::table('users')->where('email', 'race@example.test')->delete();
            DB::beginTransaction();
        }
    }

    public function test_invalid_password_is_rejected(): void
    {
        $owner = $this->makeUser('owner');

        $response = $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => 'Kasir Lemah',
            'email' => 'weak.password@example.test',
            'password' => 'short123456',
            'password_confirmation' => 'short123456',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertDatabaseMissing('users', ['email' => 'weak.password@example.test']);
    }

    public function test_exactly_twelve_character_password_is_accepted(): void
    {
        $owner = $this->makeUser('owner');

        $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => 'Kasir Dua Belas',
            'email' => 'exactly.twelve@example.test',
            'password' => 'Abcdefghij12',
            'password_confirmation' => 'Abcdefghij12',
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'exactly.twelve@example.test');

        $cashier = User::where('email', 'exactly.twelve@example.test')->firstOrFail();
        $this->assertTrue(Hash::check('Abcdefghij12', $cashier->password));
    }

    public function test_password_confirmation_mismatch_is_rejected_through_the_api(): void
    {
        $owner = $this->makeUser('owner');

        $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => 'Kasir Konfirmasi',
            'email' => 'confirmation.mismatch@example.test',
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret654321',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        $this->assertDatabaseMissing('users', ['email' => 'confirmation.mismatch@example.test']);
    }

    public function test_name_maximum_length_is_enforced(): void
    {
        $owner = $this->makeUser('owner');

        $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => str_repeat('a', 101),
            'email' => 'name.too.long@example.test',
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret123456',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        $this->assertDatabaseMissing('users', ['email' => 'name.too.long@example.test']);

        $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => str_repeat('b', 100),
            'email' => 'name.maximum@example.test',
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret123456',
        ])->assertCreated();
    }

    public function test_email_maximum_length_is_enforced(): void
    {
        $owner = $this->makeUser('owner');

        $localPart = 'cashier255';
        $domainPrefix = str_repeat('b', 63).'.'.str_repeat('c', 63).'.'.str_repeat('d', 63).'.';
        $tooLongEmail = $localPart.'@'.$domainPrefix.str_repeat('e', 49).'.com';

        $this->assertSame(256, strlen($tooLongEmail));

        $this->actingAs($owner)->postJson('/api/cashiers', [
            'name' => 'Kasir Email Panjang',
            'email' => $tooLongEmail,
            'password' => 'Secret123456',
            'password_confirmation' => 'Secret123456',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->assertDatabaseMissing('users', ['email' => $tooLongEmail]);
    }

    public function test_missing_cashier_id_returns_not_found(): void
    {
        $owner = $this->makeUser('owner');
        $missingId = (int) User::max('id') + 100;

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$missingId}/deactivate")
            ->assertNotFound();

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$missingId}/reactivate")
            ->assertNotFound();

        $this->actingAs($owner)
            ->putJson("/api/cashiers/{$missingId}/password", [
                'password' => 'Secret123456',
                'password_confirmation' => 'Secret123456',
            ])
            ->assertNotFound();
    }

    public function test_owner_can_deactivate_cashier_and_sessions_are_invalidated(): void
    {
        config(['session.driver' => 'database', 'session.connection' => null]);

        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier', true, null, 'Password12345');
        $otherCashier = $this->makeUser('cashier');

        $this->rememberSession($cashier, 'cashier-session-to-revoke');
        $this->rememberSession($otherCashier, 'other-cashier-session');
        $this->rememberSession($owner, 'owner-session');

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/deactivate")
            ->assertOk()
            ->assertJsonPath('message', 'Akun kasir berhasil dinonaktifkan.')
            ->assertJsonPath('data.is_active', false);

        $this->assertFalse($cashier->fresh()->is_active);
        $this->assertDatabaseMissing('sessions', ['id' => 'cashier-session-to-revoke']);
        $this->assertDatabaseHas('sessions', ['id' => 'other-cashier-session']);
        $this->assertDatabaseHas('sessions', ['id' => 'owner-session']);

        $this->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'Password12345',
        ])->assertUnprocessable();
    }

    public function test_owner_can_reactivate_cashier_and_cashier_can_authenticate_again(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier', false, null, 'Password12345');

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/reactivate")
            ->assertOk()
            ->assertJsonPath('message', 'Akun kasir berhasil diaktifkan.')
            ->assertJsonPath('data.is_active', true);

        $this->assertTrue($cashier->fresh()->is_active);

        $this->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'Password12345',
        ])->assertOk()->assertJsonPath('user.role', 'cashier');
    }

    public function test_owner_can_reset_cashier_password_and_sessions_are_invalidated(): void
    {
        config(['session.driver' => 'database', 'session.connection' => null]);

        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier', true, null, 'OldPassword123');
        $otherCashier = $this->makeUser('cashier');

        $this->rememberSession($cashier, 'password-reset-session');
        $this->rememberSession($otherCashier, 'other-password-reset-session');
        $this->rememberSession($owner, 'owner-password-reset-session');

        $this->actingAs($owner)
            ->putJson("/api/cashiers/{$cashier->id}/password", [
                'password' => 'NewPassword123',
                'password_confirmation' => 'NewPassword123',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Password kasir berhasil direset.');

        $freshCashier = $cashier->fresh();
        $this->assertTrue(Hash::check('NewPassword123', $freshCashier->password));
        $this->assertFalse(Hash::check('OldPassword123', $freshCashier->password));
        $this->assertDatabaseMissing('sessions', ['id' => 'password-reset-session']);
        $this->assertDatabaseHas('sessions', ['id' => 'other-password-reset-session']);
        $this->assertDatabaseHas('sessions', ['id' => 'owner-password-reset-session']);

        $this->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'OldPassword123',
        ])->assertUnprocessable();

        $this->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'NewPassword123',
        ])->assertOk();
    }

    public function test_owner_can_reset_password_for_inactive_cashier_and_sessions_are_invalidated(): void
    {
        config(['session.driver' => 'database', 'session.connection' => null]);

        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier', false, null, 'OldPassword123');

        $this->rememberSession($cashier, 'inactive-password-reset-session');

        $this->actingAs($owner)
            ->putJson("/api/cashiers/{$cashier->id}/password", [
                'password' => 'NewPassword123',
                'password_confirmation' => 'NewPassword123',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Password kasir berhasil direset.');

        $cashier->refresh();
        $this->assertFalse($cashier->is_active);
        $this->assertTrue(Hash::check('NewPassword123', $cashier->password));
        $this->assertFalse(Hash::check('OldPassword123', $cashier->password));
        $this->assertDatabaseMissing('sessions', ['id' => 'inactive-password-reset-session']);
    }

    public function test_owner_cannot_target_another_owner_through_cashier_endpoints(): void
    {
        $actor = $this->makeUser('owner');
        $targetOwner = $this->makeUser('owner', true, null, 'OwnerPassword123');
        $originalHash = $targetOwner->password;

        $this->actingAs($actor)
            ->patchJson("/api/cashiers/{$targetOwner->id}/deactivate")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Hanya akun kasir yang dapat dikelola melalui endpoint ini.');

        $this->actingAs($actor)
            ->patchJson("/api/cashiers/{$targetOwner->id}/reactivate")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Hanya akun kasir yang dapat dikelola melalui endpoint ini.');

        $this->actingAs($actor)
            ->putJson("/api/cashiers/{$targetOwner->id}/password", [
                'password' => 'Replacement123',
                'password_confirmation' => 'Replacement123',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Hanya akun kasir yang dapat dikelola melalui endpoint ini.');

        $targetOwner->refresh();
        $this->assertTrue($targetOwner->is_active);
        $this->assertSame('owner', $targetOwner->role);
        $this->assertSame($originalHash, $targetOwner->password);
    }

    public function test_owner_target_is_rejected_before_session_configuration_validation(): void
    {
        $defaultConnection = config('database.default');

        config([
            'database.connections.session_connection_copy' => config("database.connections.{$defaultConnection}"),
            'session.driver' => 'database',
            'session.connection' => 'session_connection_copy',
        ]);

        $actor = $this->makeUser('owner');
        $targetOwner = $this->makeUser('owner');

        $this->actingAs($actor)
            ->patchJson("/api/cashiers/{$targetOwner->id}/deactivate")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Hanya akun kasir yang dapat dikelola melalui endpoint ini.');
    }

    public function test_invalid_cashier_state_transitions_are_rejected(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/reactivate")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Akun kasir sudah aktif.');

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/deactivate")
            ->assertOk();

        $this->actingAs($owner)
            ->patchJson("/api/cashiers/{$cashier->id}/deactivate")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Akun kasir sudah nonaktif.');
    }

    public function test_owner_can_list_only_cashier_accounts_without_sensitive_fields(): void
    {
        $owner = $this->makeUser('owner');
        $activeCashier = $this->makeUser('cashier');
        $inactiveCashier = $this->makeUser('cashier', false);

        $response = $this->actingAs($owner)->getJson('/api/cashiers');

        $response->assertOk()->assertJsonCount(2, 'data');

        $rows = collect($response->json('data'))->keyBy('id');
        $this->assertTrue($rows->has($activeCashier->id));
        $this->assertTrue($rows->has($inactiveCashier->id));
        $this->assertFalse($rows->has($owner->id));

        foreach ($rows as $row) {
            $this->assertSame('cashier', $row['role']);
            $this->assertArrayNotHasKey('password', $row);
            $this->assertArrayNotHasKey('remember_token', $row);
        }

        $this->assertStringNotContainsString('$2y$', $response->getContent());
    }

    public function test_session_connection_mismatch_is_refused_before_account_change(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => 'separate-session-connection',
        ]);

        $cashier = $this->makeUser('cashier');

        try {
            app(CashierAccountService::class)->deactivate($cashier);
            $this->fail('Expected atomic session invalidation to be refused.');
        } catch (LogicException $exception) {
            $this->assertStringContainsString('SESSION_CONNECTION', $exception->getMessage());
        }

        $this->assertTrue($cashier->fresh()->is_active);
    }

    public function test_password_reset_session_connection_mismatch_is_refused_before_password_change(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => 'separate-session-connection',
        ]);

        $cashier = $this->makeUser('cashier', true, null, 'OldPassword123');

        try {
            app(CashierAccountService::class)->resetPassword($cashier, 'NewPassword123');
            $this->fail('Expected atomic session invalidation to be refused.');
        } catch (LogicException $exception) {
            $this->assertStringContainsString('SESSION_CONNECTION', $exception->getMessage());
        }

        $freshCashier = $cashier->fresh();
        $this->assertTrue(Hash::check('OldPassword123', $freshCashier->password));
        $this->assertFalse(Hash::check('NewPassword123', $freshCashier->password));
    }

    public function test_session_deletion_failure_rolls_back_deactivation(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => null,
            'session.table' => 'missing_sessions_table',
        ]);

        $cashier = $this->makeUser('cashier');

        try {
            app(CashierAccountService::class)->deactivate($cashier);
            $this->fail('Expected session deletion to fail and roll back the account change.');
        } catch (QueryException) {
            // The missing session table is the intentional failure.
        }

        $this->assertTrue($cashier->fresh()->is_active);
    }

    public function test_session_deletion_failure_rolls_back_password_reset(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => null,
            'session.table' => 'missing_sessions_table',
        ]);

        $cashier = $this->makeUser('cashier', true, null, 'OldPassword123');

        try {
            app(CashierAccountService::class)->resetPassword($cashier, 'NewPassword123');
            $this->fail('Expected session deletion to fail and roll back the password change.');
        } catch (QueryException) {
            // The missing session table is the intentional failure.
        }

        $this->assertTrue(Hash::check('OldPassword123', $cashier->fresh()->password));
    }

    public function test_reactivation_does_not_require_session_connection_validation(): void
    {
        config([
            'session.driver' => 'database',
            'session.connection' => 'separate-session-connection',
        ]);

        $cashier = $this->makeUser('cashier', false);

        $reactivated = app(CashierAccountService::class)->reactivate($cashier);

        $this->assertTrue($reactivated->is_active);
        $this->assertTrue($cashier->fresh()->is_active);
    }

    public function test_non_database_sessions_do_not_require_a_session_table(): void
    {
        config([
            'session.driver' => 'array',
            'session.table' => 'missing_sessions_table',
        ]);

        $cashier = $this->makeUser('cashier');

        $deactivated = app(CashierAccountService::class)->deactivate($cashier);

        $this->assertFalse($deactivated->is_active);
        $this->assertFalse($cashier->fresh()->is_active);
    }

    private function makeUser(
        string $role,
        bool $isActive = true,
        ?string $email = null,
        string $password = 'Password12345'
    ): User {
        return User::factory()->create([
            'name' => ucfirst($role).' '.substr(uniqid(), -5),
            'email' => $email ?? $role.'.'.uniqid().'@example.test',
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
            'payload' => base64_encode(serialize([])),
            'last_activity' => now()->getTimestamp(),
        ]);
    }
}
