<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ActivityAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

class AuthActivityLoggingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Origin', 'http://localhost');
    }

    public function test_successful_login_creates_one_event_without_secret_data(): void
    {
        $user = $this->makeUser('cashier', true, 'Password12345');
        $rememberToken = $user->remember_token;

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'Password12345',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);

        $log = ActivityLog::query()->sole();

        $this->assertSame(ActivityAction::AUTH_LOGIN, $log->action);
        $this->assertSame($user->id, $log->actor_id);
        $this->assertSame(ActivityLog::TARGET_USER, $log->target_type);
        $this->assertSame($user->id, $log->target_id);
        $this->assertSame(['guard' => 'web'], $log->metadata);

        $encodedLog = json_encode($log->only([
            'actor_id',
            'action',
            'target_type',
            'target_id',
            'metadata',
        ]));

        $this->assertStringNotContainsString('Password12345', $encodedLog);
        $this->assertStringNotContainsString($rememberToken, $encodedLog);
        $this->assertStringNotContainsString('password', $encodedLog);
        $this->assertStringNotContainsString('session_id', $encodedLog);
        $this->assertStringNotContainsString('token', $encodedLog);
    }

    public function test_failed_login_does_not_create_success_event(): void
    {
        $user = $this->makeUser('cashier', true, 'Password12345');

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'WrongPassword123',
        ])->assertUnprocessable();

        $this->postJson('/api/auth/login', [
            'email' => 'missing.user@example.test',
            'password' => 'Password12345',
        ])->assertUnprocessable();

        $inactiveUser = $this->makeUser('cashier', false, 'Password12345');

        $this->postJson('/api/auth/login', [
            'email' => $inactiveUser->email,
            'password' => 'Password12345',
        ])->assertUnprocessable();

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_successful_logout_creates_one_event(): void
    {
        $user = $this->makeUser('cashier', true, 'Password12345');

        $this->actingAs($user)
            ->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Logout successful.');

        $log = ActivityLog::query()->sole();

        $this->assertSame(ActivityAction::AUTH_LOGOUT, $log->action);
        $this->assertSame($user->id, $log->actor_id);
        $this->assertSame(ActivityLog::TARGET_USER, $log->target_type);
        $this->assertSame($user->id, $log->target_id);
        $this->assertNull($log->metadata);
    }

    public function test_login_logging_failure_does_not_break_authentication(): void
    {
        $this->app->instance(ActivityLogger::class, $this->failingActivityLogger());

        $user = $this->makeUser('cashier', true, 'Password12345');

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'Password12345',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logout_logging_failure_does_not_break_logout(): void
    {
        $this->app->instance(ActivityLogger::class, $this->failingActivityLogger());

        $user = $this->makeUser('cashier', true, 'Password12345');

        $this->actingAs($user)
            ->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Logout successful.');

        $this->assertDatabaseCount('activity_logs', 0);
    }

    private function makeUser(
        string $role,
        bool $isActive = true,
        string $password = 'Password12345',
    ): User {
        return User::factory()->create([
            'name' => ucfirst($role).' '.substr(uniqid(), -5),
            'email' => $role.'.'.uniqid().'@example.test',
            'password' => $password,
            'role' => $role,
            'is_active' => $isActive,
        ]);
    }

    private function failingActivityLogger(): ActivityLogger
    {
        return new class extends ActivityLogger
        {
            public function record(
                string $action,
                ?User $actor,
                ?string $targetType,
                ?int $targetId,
                array $metadata = [],
                ?string $connection = null,
            ): ActivityLog {
                throw new RuntimeException('Simulated activity logging failure.');
            }
        };
    }
}
