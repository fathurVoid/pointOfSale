<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ActivityAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\PendingCommand;
use RuntimeException;
use Tests\TestCase;

class OwnerProvisioningActivityLogTest extends TestCase
{
    use RefreshDatabase;

    public function test_successful_owner_provisioning_creates_one_event_with_null_actor(): void
    {
        $password = 'Secret123456';

        $this->runCreateOwnerCommand(
            'Owner Awal',
            'owner.awal@example.test',
            $password,
            $password,
        )->assertSuccessful();

        $owner = User::where('email', 'owner.awal@example.test')->firstOrFail();

        $log = ActivityLog::query()
            ->where('action', ActivityAction::OWNER_PROVISIONED)
            ->firstOrFail();

        $this->assertNull($log->actor_id);
        $this->assertSame(ActivityLog::TARGET_USER, $log->target_type);
        $this->assertSame($owner->id, $log->target_id);
        $this->assertSame([
            'email' => $owner->email,
            'role' => 'owner',
            'is_active' => true,
            'source' => 'console',
        ], $log->metadata);

        $this->assertStringNotContainsString($password, json_encode($log->metadata));
        $this->assertDatabaseCount('activity_logs', 1);
    }

    public function test_multiple_owner_accounts_remain_supported(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Pertama',
            'owner.pertama@example.test',
            'Secret123456',
            'Secret123456',
        )->assertSuccessful();

        $this->runCreateOwnerCommand(
            'Owner Kedua',
            'owner.kedua@example.test',
            'Secret123456',
            'Secret123456',
        )->assertSuccessful();

        $this->assertSame(2, User::where('role', 'owner')->count());
        $this->assertSame(2, ActivityLog::where('action', ActivityAction::OWNER_PROVISIONED)->count());
    }

    public function test_duplicate_and_invalid_owner_provisioning_do_not_create_events(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Awal',
            'owner.awal@example.test',
            'Secret123456',
            'Secret123456',
        )->assertSuccessful();

        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', 'Owner Duplikat')
            ->expectsQuestion('Owner email', 'owner.awal@example.test')
            ->assertFailed();

        $this->runCreateOwnerCommand(
            'Owner Invalid',
            'owner.invalid@example.test',
            'short',
            'short',
        )->assertFailed();

        $this->assertDatabaseCount('activity_logs', 1);
        $this->assertDatabaseMissing('users', ['email' => 'owner.invalid@example.test']);
    }

    public function test_activity_log_failure_rolls_back_owner_creation(): void
    {
        $this->mock(ActivityLogger::class, function ($mock) {
            $mock->shouldReceive('record')
                ->andThrow(new RuntimeException('Simulated activity log failure.'));
        });

        $this->runCreateOwnerCommand(
            'Owner Rollback',
            'owner.rollback@example.test',
            'Secret123456',
            'Secret123456',
        )
            ->expectsOutputToContain('could not be created')
            ->assertFailed();

        $this->assertDatabaseMissing('users', ['email' => 'owner.rollback@example.test']);
        $this->assertDatabaseCount('activity_logs', 0);
    }

    private function runCreateOwnerCommand(
        string $name,
        string $email,
        string $password,
        string $passwordConfirmation,
    ): PendingCommand {
        return $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', $name)
            ->expectsQuestion('Owner email', $email)
            ->expectsQuestion('Owner password (minimum 12 characters)', $password)
            ->expectsQuestion('Confirm owner password', $passwordConfirmation);
    }
}
