<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ActivityLogSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_activity_logs_has_required_columns_and_no_updated_at(): void
    {
        $this->assertTrue(Schema::hasColumns('activity_logs', [
            'id',
            'actor_id',
            'action',
            'target_type',
            'target_id',
            'metadata',
            'created_at',
        ]));

        $this->assertFalse(Schema::hasColumn('activity_logs', 'updated_at'));
    }

    public function test_activity_logs_has_expected_indexes(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            $this->markTestSkipped('SQLite index introspection is used for this schema assertion.');
        }

        $indexedColumns = [];

        foreach (DB::select("PRAGMA index_list('activity_logs')") as $index) {
            $indexedColumns[] = collect(DB::select("PRAGMA index_info('{$index->name}')"))
                ->pluck('name')
                ->all();
        }

        $this->assertContains(['created_at', 'id'], $indexedColumns);
        $this->assertContains(['actor_id', 'created_at'], $indexedColumns);
        $this->assertContains(['action', 'created_at'], $indexedColumns);
        $this->assertContains(['target_type', 'target_id', 'created_at'], $indexedColumns);
    }

    public function test_actor_foreign_key_restricts_user_deletion(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        ActivityLog::create([
            'actor_id' => $owner->id,
            'action' => 'auth.login',
            'target_type' => ActivityLog::TARGET_USER,
            'target_id' => $owner->id,
            'metadata' => ['guard' => 'web'],
            'created_at' => now(),
        ]);

        $restricted = false;

        try {
            DB::transaction(function () use ($owner) {
                $owner->delete();
            });
        } catch (QueryException) {
            // The restrict-on-delete foreign key is the intentional failure.
            $restricted = true;
        }

        $this->assertTrue(
            $restricted,
            'Deleting a user referenced by an activity log must be restricted.'
        );
        $this->assertDatabaseHas('users', ['id' => $owner->id]);
    }

    public function test_metadata_is_cast_to_array_and_null_actor_is_supported(): void
    {
        $owner = User::factory()->create([
            'role' => 'owner',
            'is_active' => true,
        ]);

        $log = ActivityLog::create([
            'actor_id' => null,
            'action' => 'owner.provisioned',
            'target_type' => ActivityLog::TARGET_USER,
            'target_id' => $owner->id,
            'metadata' => [
                'email' => $owner->email,
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
            'created_at' => now(),
        ]);

        $log->refresh();

        $this->assertNull($log->actor_id);
        $this->assertSame($owner->id, $log->target_id);
        $this->assertSame([
            'email' => $owner->email,
            'role' => 'owner',
            'is_active' => true,
            'source' => 'console',
        ], $log->metadata);
    }
}
