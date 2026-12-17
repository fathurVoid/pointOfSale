<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\PendingCommand;
use RuntimeException;
use Tests\TestCase;

class CreateOwnerCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_command_creates_initial_owner_on_empty_database(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Awal',
            'owner.awal@example.test',
            'Secret123456',
            'Secret123456',
        )->assertSuccessful();

        $owner = User::where('email', 'owner.awal@example.test')->firstOrFail();

        $this->assertSame('Owner Awal', $owner->name);
        $this->assertSame('owner', $owner->role);
        $this->assertTrue($owner->is_active);
        $this->assertTrue(Hash::check('Secret123456', $owner->password));
        $this->assertNotSame('Secret123456', $owner->password);
        $this->assertSame(1, User::where('role', 'owner')->count());
    }

    public function test_command_allows_multiple_owners_and_preserves_existing_accounts(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Pertama',
            'owner.pertama@example.test',
            'Secret123456',
            'Secret123456',
        )->assertSuccessful();

        $firstOwner = User::where('email', 'owner.pertama@example.test')->firstOrFail();
        $firstPasswordHash = $firstOwner->password;

        $this->runCreateOwnerCommand(
            'Owner Kedua',
            'owner.kedua@example.test',
            'Another123456',
            'Another123456',
        )->assertSuccessful();

        $this->assertSame(2, User::where('role', 'owner')->count());
        $this->assertSame(2, User::where('role', 'owner')->where('is_active', true)->count());

        $firstOwner->refresh();
        $secondOwner = User::where('email', 'owner.kedua@example.test')->firstOrFail();

        $this->assertSame('Owner Pertama', $firstOwner->name);
        $this->assertTrue($firstOwner->is_active);
        $this->assertSame($firstPasswordHash, $firstOwner->password);
        $this->assertTrue(Hash::check('Secret123456', $firstOwner->password));

        $this->assertSame('Owner Kedua', $secondOwner->name);
        $this->assertSame('owner', $secondOwner->role);
        $this->assertTrue($secondOwner->is_active);
        $this->assertTrue(Hash::check('Another123456', $secondOwner->password));
    }

    public function test_command_rejects_duplicate_email_without_modifying_existing_account(): void
    {
        $existing = User::factory()->create([
            'name' => 'Kasir Lama',
            'email' => 'duplicate.owner@example.test',
            'password' => 'Original123456',
            'role' => 'cashier',
            'is_active' => true,
        ]);
        $originalPasswordHash = $existing->password;

        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', 'Owner Duplikat')
            ->expectsQuestion('Owner email', 'DUPLICATE.OWNER@EXAMPLE.TEST')
            ->expectsOutputToContain('already registered')
            ->assertFailed();

        $this->assertSame(1, User::where('email', 'duplicate.owner@example.test')->count());

        $existing->refresh();
        $this->assertSame('Kasir Lama', $existing->name);
        $this->assertSame('cashier', $existing->role);
        $this->assertTrue($existing->is_active);
        $this->assertSame($originalPasswordHash, $existing->password);
        $this->assertTrue(Hash::check('Original123456', $existing->password));
    }

    public function test_command_rejects_password_shorter_than_twelve_characters(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Pendek',
            'owner.pendek@example.test',
            'short123456',
            'short123456',
        )
            ->expectsOutputToContain('at least 12 characters')
            ->assertFailed();

        $this->assertDatabaseMissing('users', ['email' => 'owner.pendek@example.test']);
    }

    public function test_command_counts_password_characters_not_bytes(): void
    {
        $elevenCharacterPassword = str_repeat('é', 11);

        $this->runCreateOwnerCommand(
            'Owner Multibyte',
            'owner.multibyte@example.test',
            $elevenCharacterPassword,
            $elevenCharacterPassword,
        )
            ->expectsOutputToContain('at least 12 characters')
            ->assertFailed();

        $this->assertDatabaseMissing('users', ['email' => 'owner.multibyte@example.test']);
    }

    public function test_command_rejects_password_confirmation_mismatch(): void
    {
        $this->runCreateOwnerCommand(
            'Owner Beda',
            'owner.beda@example.test',
            'Secret123456',
            'Secret654321',
        )
            ->expectsOutputToContain('at least 12 characters')
            ->assertFailed();

        $this->assertDatabaseMissing('users', ['email' => 'owner.beda@example.test']);
    }

    public function test_command_rejects_invalid_email(): void
    {
        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', 'Owner Email Salah')
            ->expectsQuestion('Owner email', 'not-an-email')
            ->expectsOutputToContain('valid email address')
            ->assertFailed();

        $this->assertSame(0, User::count());
    }

    public function test_command_rejects_empty_name(): void
    {
        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', '   ')
            ->expectsOutputToContain('Name cannot be empty')
            ->assertFailed();

        $this->assertSame(0, User::count());
    }

    public function test_command_rejects_name_longer_than_maximum(): void
    {
        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', str_repeat('a', 101))
            ->expectsOutputToContain('100 characters')
            ->assertFailed();

        $this->assertSame(0, User::count());
    }

    public function test_command_rejects_email_longer_than_maximum(): void
    {
        $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', 'Owner Email Panjang')
            ->expectsQuestion('Owner email', str_repeat('a', 244).'@example.com')
            ->expectsOutputToContain('255 characters')
            ->assertFailed();

        $this->assertSame(0, User::count());
    }

    public function test_command_reports_unique_constraint_race_as_already_registered(): void
    {
        User::creating(function (): void {
            throw new UniqueConstraintViolationException(
                'sqlite',
                'insert into "users" ("name", "email", "password", "role", "is_active") values (?, ?, ?, ?, ?)',
                [],
                new RuntimeException('Simulated concurrent unique conflict.'),
            );
        });

        try {
            $this->runCreateOwnerCommand(
                'Owner Race',
                'owner.race@example.test',
                'Secret123456',
                'Secret123456',
            )
                ->expectsOutputToContain('already registered')
                ->assertFailed();
        } finally {
            User::flushEventListeners();
        }

        $this->assertDatabaseMissing('users', ['email' => 'owner.race@example.test']);
    }

    private function runCreateOwnerCommand(
        string $name,
        string $email,
        string $password,
        string $confirmation,
    ): PendingCommand {
        return $this->artisan('app:create-owner')
            ->expectsQuestion('Owner name', $name)
            ->expectsQuestion('Owner email', $email)
            ->expectsQuestion('Owner password (minimum 12 characters)', $password)
            ->expectsQuestion('Confirm owner password', $confirmation);
    }
}
