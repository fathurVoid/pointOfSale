<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\ActivityAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ActivityLogApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Origin', 'http://localhost');
    }

    public function test_guests_cashiers_and_inactive_owners_cannot_access_activity_logs(): void
    {
        $cashier = $this->makeUser('cashier');
        $inactiveOwner = $this->makeUser('owner', false);

        $this->getJson('/api/activity-logs')->assertUnauthorized();

        $this->actingAs($cashier)
            ->getJson('/api/activity-logs')
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->getJson('/api/activity-logs')
            ->assertForbidden();
    }

    public function test_active_owner_sees_a_stable_paginated_response(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $log = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $cashier,
            [
                'email' => $cashier->email,
                'role' => 'cashier',
                'is_active' => true,
            ],
        );

        $response = $this->actingAs($owner)
            ->getJson('/api/activity-logs')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.last_page', 1)
            ->assertJsonPath('meta.per_page', 20)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonCount(1, 'data');

        $record = $response->json('data.0');

        $this->assertSame([
            'id',
            'action',
            'actor',
            'target',
            'metadata',
            'created_at',
        ], array_keys($record));

        $this->assertSame([
            'id',
            'name',
            'email',
        ], array_keys($record['actor']));

        $this->assertSame($log->id, $record['id']);
        $this->assertSame(ActivityAction::CASHIER_CREATED, $record['action']);
        $this->assertSame([
            'id' => $owner->id,
            'name' => $owner->name,
            'email' => $owner->email,
        ], $record['actor']);
        $this->assertSame([
            'type' => ActivityLog::TARGET_USER,
            'id' => $cashier->id,
            'label' => $cashier->name,
        ], $record['target']);
        $this->assertSame([
            'email' => $cashier->email,
            'role' => 'cashier',
            'is_active' => true,
        ], $record['metadata']);
    }

    public function test_filters_work_individually_and_together(): void
    {
        $owner = $this->makeUser('owner');
        $otherOwner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $created = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $cashier,
            ['is_active' => true],
            '2026-12-10 10:00:00',
        );
        $deactivated = $this->makeLog(
            ActivityAction::CASHIER_DEACTIVATED,
            $otherOwner,
            $cashier,
            ['is_active' => ['before' => true, 'after' => false]],
            '2026-12-11 10:00:00',
        );
        $provisioned = $this->makeLog(
            ActivityAction::OWNER_PROVISIONED,
            null,
            $owner,
            ['role' => 'owner', 'source' => 'console'],
            '2026-12-12 10:00:00',
        );
        $login = $this->makeLog(
            ActivityAction::AUTH_LOGIN,
            $owner,
            $owner,
            ['guard' => 'web'],
            '2026-12-13 10:00:00',
        );
        $nullTarget = $this->makeLog(
            ActivityAction::AUTH_LOGOUT,
            $otherOwner,
            null,
            [],
            '2026-12-14 10:00:00',
        );

        $this->assertSame(
            [$login->id, $created->id],
            $this->logIds($owner, '?actor_id='.$owner->id),
        );

        $this->assertSame(
            [$login->id],
            $this->logIds($owner, '?action='.ActivityAction::AUTH_LOGIN),
        );

        $this->assertSame(
            [$login->id, $provisioned->id, $deactivated->id, $created->id],
            $this->logIds($owner, '?target_type='.ActivityLog::TARGET_USER),
        );

        $this->assertSame(
            [$deactivated->id, $created->id],
            $this->logIds(
                $owner,
                '?target_type='.ActivityLog::TARGET_USER.'&target_id='.$cashier->id,
            ),
        );

        $this->assertSame(
            [$nullTarget->id, $login->id, $provisioned->id],
            $this->logIds($owner, '?start_date=2026-12-12'),
        );

        $this->assertSame(
            [$deactivated->id, $created->id],
            $this->logIds($owner, '?end_date=2026-12-11'),
        );

        $this->assertSame(
            [$deactivated->id],
            $this->logIds(
                $owner,
                '?actor_id='.$otherOwner->id
                .'&target_type='.ActivityLog::TARGET_USER
                .'&target_id='.$cashier->id
                .'&start_date=2026-12-11'
                .'&end_date=2026-12-11',
            ),
        );
    }

    public function test_pagination_defaults_and_limits_are_enforced(): void
    {
        $owner = $this->makeUser('owner');

        for ($index = 0; $index < 25; $index++) {
            $this->makeLog(
                ActivityAction::AUTH_LOGIN,
                $owner,
                $owner,
                ['guard' => 'web'],
                Carbon::parse('2026-12-01 00:00:00')->addMinutes($index)->toDateTimeString(),
            );
        }

        $this->actingAs($owner)
            ->getJson('/api/activity-logs')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 20)
            ->assertJsonPath('meta.total', 25)
            ->assertJsonCount(20, 'data');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?per_page=5&page=2')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 5)
            ->assertJsonPath('meta.per_page', 5)
            ->assertJsonPath('meta.total', 25)
            ->assertJsonCount(5, 'data');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?per_page=100')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 100)
            ->assertJsonCount(25, 'data');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?per_page=0')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');
    }

    public function test_sorting_is_deterministic_by_created_at_then_id_descending(): void
    {
        $owner = $this->makeUser('owner');

        $first = $this->makeLog(
            ActivityAction::AUTH_LOGIN,
            $owner,
            $owner,
            ['guard' => 'web'],
            '2026-12-15 10:00:00',
        );
        $second = $this->makeLog(
            ActivityAction::AUTH_LOGOUT,
            $owner,
            $owner,
            [],
            '2026-12-15 10:00:00',
        );
        $third = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $owner,
            ['source' => 'test'],
            '2026-12-15 10:00:00',
        );

        $this->assertSame(
            [$third->id, $second->id, $first->id],
            $this->logIds($owner),
        );
    }

    public function test_invalid_parameters_return_validation_errors(): void
    {
        $owner = $this->makeUser('owner');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?action=unknown.action')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('action');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?target_type=product')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('target_type');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?target_id=1')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('target_type');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?target_type=user&target_id=0')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('target_id');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?actor_id=999999')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('actor_id');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?start_date=not-a-date')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_date');

        $this->actingAs($owner)
            ->getJson('/api/activity-logs?start_date=2026-12-15&end_date=2026-12-14')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('end_date');
    }

    public function test_null_actor_null_target_and_target_label_fallback_are_serialized_safely(): void
    {
        $owner = $this->makeUser('owner');

        $provisioned = $this->makeLog(
            ActivityAction::OWNER_PROVISIONED,
            null,
            $owner,
            ['role' => 'owner', 'source' => 'console'],
            '2026-12-15 10:00:00',
        );
        $missingTarget = $this->makeLog(
            ActivityAction::CASHIER_DEACTIVATED,
            $owner,
            null,
            ['is_active' => ['before' => true, 'after' => false]],
            '2026-12-15 10:01:00',
            targetId: 999999,
        );
        $nullTarget = $this->makeLog(
            ActivityAction::AUTH_LOGOUT,
            $owner,
            null,
            [],
            '2026-12-15 10:02:00',
        );

        $data = collect(
            $this->actingAs($owner)
                ->getJson('/api/activity-logs')
                ->assertOk()
                ->json('data')
        )->keyBy('id');

        $this->assertNull($data[$provisioned->id]['actor']);
        $this->assertSame($owner->name, $data[$provisioned->id]['target']['label']);
        $this->assertSame('User #999999', $data[$missingTarget->id]['target']['label']);
        $this->assertNull($data[$nullTarget->id]['target']);
    }

    public function test_response_exposes_only_schema_validated_metadata(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $valid = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $cashier,
            [
                'email' => $cashier->email,
                'role' => 'cashier',
                'is_active' => true,
            ],
            '2026-12-15 10:00:00',
        );
        $validOwner = $this->makeLog(
            ActivityAction::OWNER_PROVISIONED,
            null,
            $owner,
            [
                'email' => $owner->email,
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
            '2026-12-15 10:01:00',
        );
        $extraKey = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $cashier,
            [
                'email' => $cashier->email,
                'role' => 'cashier',
                'is_active' => true,
                'debug' => 'legacy-debug-secret',
            ],
            '2026-12-15 10:02:00',
        );
        $sensitive = $this->makeLog(
            ActivityAction::AUTH_LOGIN,
            $owner,
            $owner,
            [
                'guard' => 'web',
                'password' => 'LegacyPassword12345',
            ],
            '2026-12-15 10:03:00',
        );
        $malformed = $this->makeLog(
            ActivityAction::CASHIER_DEACTIVATED,
            $owner,
            $cashier,
            ['is_active' => ['before' => true, 'after' => false]],
            '2026-12-15 10:04:00',
        );
        $nested = $this->makeLog(
            ActivityAction::CASHIER_DEACTIVATED,
            $owner,
            $cashier,
            [
                'is_active' => [
                    'before' => true,
                    'after' => false,
                    'session_id' => 'LegacySession12345',
                ],
                'sessions_revoked' => true,
            ],
            '2026-12-15 10:05:00',
        );
        $partial = $this->makeLog(
            ActivityAction::CASHIER_CREATED,
            $owner,
            $cashier,
            ['is_active' => true],
            '2026-12-15 10:06:00',
        );
        $unknownAction = $this->makeLog(
            'legacy.action',
            $owner,
            $owner,
            ['guard' => 'web'],
            '2026-12-15 10:07:00',
        );
        $logout = $this->makeLog(
            ActivityAction::AUTH_LOGOUT,
            $owner,
            $owner,
            [],
            '2026-12-15 10:08:00',
        );

        $response = $this->actingAs($owner)
            ->getJson('/api/activity-logs?per_page=50')
            ->assertOk();

        $data = collect($response->json('data'))->keyBy('id');

        $this->assertSame([
            'email' => $cashier->email,
            'role' => 'cashier',
            'is_active' => true,
        ], $data[$valid->id]['metadata']);
        $this->assertSame([
            'email' => $owner->email,
            'role' => 'owner',
            'is_active' => true,
            'source' => 'console',
        ], $data[$validOwner->id]['metadata']);
        $this->assertNull($data[$extraKey->id]['metadata']);
        $this->assertNull($data[$sensitive->id]['metadata']);
        $this->assertNull($data[$malformed->id]['metadata']);
        $this->assertNull($data[$nested->id]['metadata']);
        $this->assertNull($data[$partial->id]['metadata']);
        $this->assertNull($data[$unknownAction->id]['metadata']);
        $this->assertNull($data[$logout->id]['metadata']);

        $content = $response->getContent();

        $this->assertStringNotContainsString('legacy-debug-secret', $content);
        $this->assertStringNotContainsString('LegacyPassword12345', $content);
        $this->assertStringNotContainsString('LegacySession12345', $content);
        $this->assertStringNotContainsString('"debug"', $content);
        $this->assertStringNotContainsString('"password"', $content);
        $this->assertStringNotContainsString('"session_id"', $content);
    }

    public function test_response_does_not_leak_authentication_secrets(): void
    {
        $owner = $this->makeUser('owner');
        $cashier = $this->makeUser('cashier');

        $this->makeLog(
            ActivityAction::CASHIER_PASSWORD_RESET,
            $owner,
            $cashier,
            ['sessions_revoked' => true],
            '2026-12-15 10:00:00',
        );

        $response = $this->actingAs($owner)
            ->getJson('/api/activity-logs')
            ->assertOk()
            ->assertJsonMissingPath('data.0.actor.password')
            ->assertJsonMissingPath('data.0.actor.remember_token')
            ->assertJsonMissingPath('data.0.password')
            ->assertJsonMissingPath('data.0.session_id')
            ->assertJsonMissingPath('data.0.token');

        $content = $response->getContent();

        $this->assertStringNotContainsString($owner->password, $content);
        $this->assertStringNotContainsString($owner->remember_token, $content);
        $this->assertStringNotContainsString($cashier->password, $content);
        $this->assertStringNotContainsString('"password"', $content);
        $this->assertStringNotContainsString('"remember_token"', $content);
        $this->assertStringNotContainsString('"session_id"', $content);
    }

    /**
     * @return array<int, int>
     */
    private function logIds(User $owner, string $query = ''): array
    {
        $response = $this->actingAs($owner)
            ->getJson('/api/activity-logs'.$query)
            ->assertOk();

        return collect($response->json('data'))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();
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

    /**
     * @param  array<string, mixed>  $metadata
     */
    private function makeLog(
        string $action,
        ?User $actor,
        ?User $target,
        array $metadata = [],
        ?string $createdAt = null,
        ?int $targetId = null,
    ): ActivityLog {
        $resolvedTargetId = $target?->id ?? $targetId;

        return ActivityLog::create([
            'actor_id' => $actor?->id,
            'action' => $action,
            'target_type' => $resolvedTargetId === null ? null : ActivityLog::TARGET_USER,
            'target_id' => $resolvedTargetId,
            'metadata' => $metadata === [] ? null : $metadata,
            'created_at' => $createdAt === null ? now() : Carbon::parse($createdAt),
        ]);
    }
}
