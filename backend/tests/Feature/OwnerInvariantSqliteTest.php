<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\OwnerInvariantGuard;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class OwnerInvariantSqliteTest extends TestCase
{
    private const CONNECTION = 'owner_guard_sqlite';

    public function test_guard_runs_on_sqlite_without_postgres_advisory_lock_sql(): void
    {
        $originalConnection = DB::getDefaultConnection();

        config([
            'database.connections.'.self::CONNECTION => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
        ]);
        DB::purge(self::CONNECTION);
        DB::setDefaultConnection(self::CONNECTION);
        config(['database.default' => self::CONNECTION]);

        try {
            $this->createUsersTable();
            $guard = app(OwnerInvariantGuard::class);

            $owner = User::on(self::CONNECTION)->forceCreate([
                'name' => 'Owner SQLite',
                'email' => 'owner.sqlite@example.test',
                'password' => 'Password12345',
                'role' => 'owner',
                'is_active' => true,
            ]);

            try {
                DB::connection(self::CONNECTION)->transaction(function () use ($guard, $owner): void {
                    $guard->lockAndAssertCanDeactivate($owner->id);
                });

                $this->fail('Expected SQLite guard to protect the last active Owner.');
            } catch (HttpException $exception) {
                $this->assertSame(422, $exception->getStatusCode());
            }

            $secondOwner = User::on(self::CONNECTION)->forceCreate([
                'name' => 'Owner SQLite Kedua',
                'email' => 'owner.sqlite.kedua@example.test',
                'password' => 'Password12345',
                'role' => 'owner',
                'is_active' => true,
            ]);

            DB::connection(self::CONNECTION)->transaction(function () use ($guard, $owner): void {
                $lockedOwner = $guard->lockAndAssertCanDeactivate($owner->id);
                $lockedOwner->is_active = false;
                $lockedOwner->save();
            });

            $this->assertFalse($owner->fresh()->is_active);
            $this->assertTrue($secondOwner->fresh()->is_active);
            $this->assertSame(
                1,
                User::on(self::CONNECTION)->where('role', 'owner')->where('is_active', true)->count(),
            );
        } finally {
            DB::disconnect(self::CONNECTION);
            DB::purge(self::CONNECTION);
            DB::setDefaultConnection($originalConnection);
            config(['database.default' => $originalConnection]);
        }
    }

    private function createUsersTable(): void
    {
        Schema::connection(self::CONNECTION)->create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->string('role', 20);
            $table->boolean('is_active')->default(true);
            $table->rememberToken();
            $table->timestamps();
        });
    }
}
