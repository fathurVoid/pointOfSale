<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ActivityAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

class ActivityLoggerTest extends TestCase
{
    use RefreshDatabase;

    public function test_logger_stores_allowlisted_metadata_and_null_actor(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        $log = app(ActivityLogger::class)->record(
            ActivityAction::OWNER_PROVISIONED,
            null,
            ActivityLog::TARGET_USER,
            $owner->id,
            [
                'email' => $owner->email,
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
        );

        $this->assertNull($log->actor_id);
        $this->assertSame($owner->id, $log->target_id);
        $this->assertSame([
            'email' => $owner->email,
            'role' => 'owner',
            'is_active' => true,
            'source' => 'console',
        ], $log->metadata);
    }

    public function test_logger_rejects_forbidden_metadata_keys(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        try {
            app(ActivityLogger::class)->record(
                ActivityAction::AUTH_LOGIN,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['password' => 'Secret123456'],
            );

            $this->fail('Forbidden metadata keys must be rejected.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString('forbidden', $exception->getMessage());
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_rejects_nested_forbidden_metadata_keys(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        try {
            app(ActivityLogger::class)->record(
                ActivityAction::AUTH_LOGIN,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['context' => ['remember_token' => 'secret-token']],
            );

            $this->fail('Nested forbidden metadata keys must be rejected.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString('forbidden', $exception->getMessage());
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_rejects_model_values_in_metadata(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        try {
            app(ActivityLogger::class)->record(
                ActivityAction::AUTH_LOGIN,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['actor' => $owner],
            );

            $this->fail('Model values must not be serialized into metadata.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString('scalar or array', $exception->getMessage());
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_does_not_commit_an_outer_transaction(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        try {
            DB::transaction(function () use ($owner) {
                app(ActivityLogger::class)->record(
                    ActivityAction::AUTH_LOGIN,
                    $owner,
                    ActivityLog::TARGET_USER,
                    $owner->id,
                    ['guard' => 'web'],
                );

                throw new RuntimeException('Roll back the outer transaction.');
            });

            $this->fail('The outer transaction should have been rolled back.');
        } catch (RuntimeException) {
            // The intentional rollback is the expected outcome.
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_uses_the_user_model_connection_by_default(): void
    {
        $expectedConnection = (new User)->getConnectionName() ?: DB::getDefaultConnection();

        $this->assertSame($expectedConnection, app(ActivityLogger::class)->connectionName());
    }

    public function test_logger_accepts_legitimate_metadata_for_every_supported_action(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);
        $cashier = User::factory()->create([
            'role' => 'cashier',
            'is_active' => true,
        ]);
        $logger = app(ActivityLogger::class);

        $created = $logger->record(
            ActivityAction::CASHIER_CREATED,
            $owner,
            ActivityLog::TARGET_USER,
            $cashier->id,
            [
                'email' => $cashier->email,
                'role' => 'cashier',
                'is_active' => true,
            ],
        );

        $deactivated = $logger->record(
            ActivityAction::CASHIER_DEACTIVATED,
            $owner,
            ActivityLog::TARGET_USER,
            $cashier->id,
            [
                'is_active' => ['before' => true, 'after' => false],
                'sessions_revoked' => true,
            ],
        );

        $reactivated = $logger->record(
            ActivityAction::CASHIER_REACTIVATED,
            $owner,
            ActivityLog::TARGET_USER,
            $cashier->id,
            [
                'is_active' => ['before' => false, 'after' => true],
            ],
        );

        $passwordReset = $logger->record(
            ActivityAction::CASHIER_PASSWORD_RESET,
            $owner,
            ActivityLog::TARGET_USER,
            $cashier->id,
            ['sessions_revoked' => false],
        );

        $provisioned = $logger->record(
            ActivityAction::OWNER_PROVISIONED,
            null,
            ActivityLog::TARGET_USER,
            $owner->id,
            [
                'email' => $owner->email,
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
        );

        $login = $logger->record(
            ActivityAction::AUTH_LOGIN,
            $owner,
            ActivityLog::TARGET_USER,
            $owner->id,
            ['guard' => 'web'],
        );

        $logout = $logger->record(
            ActivityAction::AUTH_LOGOUT,
            $owner,
            ActivityLog::TARGET_USER,
            $owner->id,
        );

        $this->assertSame([
            'email' => $cashier->email,
            'role' => 'cashier',
            'is_active' => true,
        ], $created->metadata);
        $this->assertSame([
            'is_active' => ['before' => true, 'after' => false],
            'sessions_revoked' => true,
        ], $deactivated->metadata);
        $this->assertSame([
            'is_active' => ['before' => false, 'after' => true],
        ], $reactivated->metadata);
        $this->assertSame(['sessions_revoked' => false], $passwordReset->metadata);
        $this->assertSame([
            'email' => $owner->email,
            'role' => 'owner',
            'is_active' => true,
            'source' => 'console',
        ], $provisioned->metadata);
        $this->assertSame(['guard' => 'web'], $login->metadata);
        $this->assertNull($logout->metadata);
        $this->assertDatabaseCount('activity_logs', 7);
    }

    public function test_logger_rejects_unknown_and_wrong_action_metadata_keys(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);
        $logger = app(ActivityLogger::class);

        $this->assertLoggerRejects(
            fn () => $logger->record(
                ActivityAction::AUTH_LOGIN,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['guard' => 'web', 'unexpected' => 'value'],
            ),
            'not permitted',
        );

        $this->assertLoggerRejects(
            fn () => $logger->record(
                ActivityAction::AUTH_LOGIN,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['email' => $owner->email],
            ),
            'not permitted',
        );

        $this->assertLoggerRejects(
            fn () => $logger->record(
                ActivityAction::AUTH_LOGOUT,
                $owner,
                ActivityLog::TARGET_USER,
                $owner->id,
                ['guard' => 'web'],
            ),
            'not permitted',
        );

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_rejects_sensitive_key_variants(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);
        $logger = app(ActivityLogger::class);
        $sensitiveKeys = [
            'password',
            'password_confirmation',
            'passwordConfirmation',
            'remember_token',
            'rememberToken',
            'session_id',
            'sessionId',
            'access_token',
            'accessToken',
            'personal_access_token',
            'ip_address',
            'user_agent',
        ];

        foreach ($sensitiveKeys as $key) {
            $this->assertLoggerRejects(
                fn () => $logger->record(
                    ActivityAction::AUTH_LOGIN,
                    $owner,
                    ActivityLog::TARGET_USER,
                    $owner->id,
                    [$key => 'sensitive-value'],
                ),
                'forbidden',
            );
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    public function test_logger_rejects_invalid_metadata_values_and_nested_structure(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);
        $logger = app(ActivityLogger::class);

        $invalidCases = [
            [
                ActivityAction::CASHIER_CREATED,
                [
                    'email' => $owner->email,
                    'role' => 'cashier',
                    'is_active' => 1,
                ],
                'must be a boolean',
            ],
            [
                ActivityAction::OWNER_PROVISIONED,
                [
                    'email' => $owner->email,
                    'role' => 'cashier',
                    'is_active' => true,
                    'source' => 'console',
                ],
                'must be one of [owner]',
            ],
            [
                ActivityAction::OWNER_PROVISIONED,
                [
                    'email' => 'not-an-email',
                    'role' => 'owner',
                    'is_active' => true,
                    'source' => 'console',
                ],
                'valid email address',
            ],
            [
                ActivityAction::CASHIER_REACTIVATED,
                [
                    'is_active' => [
                        'before' => false,
                        'after' => true,
                        'extra' => true,
                    ],
                ],
                'not permitted',
            ],
            [
                ActivityAction::CASHIER_PASSWORD_RESET,
                ['sessions_revoked' => 'true'],
                'must be a boolean',
            ],
        ];

        foreach ($invalidCases as [$action, $metadata, $expectedMessagePart]) {
            $this->assertLoggerRejects(
                fn () => $logger->record(
                    $action,
                    $owner,
                    ActivityLog::TARGET_USER,
                    $owner->id,
                    $metadata,
                ),
                $expectedMessagePart,
            );
        }

        $this->assertDatabaseCount('activity_logs', 0);
    }

    private function assertLoggerRejects(callable $callback, string $expectedMessagePart): void
    {
        try {
            $callback();

            $this->fail('Activity metadata should have been rejected.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString($expectedMessagePart, $exception->getMessage());
        }
    }
}
