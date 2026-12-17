<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\ActivityAction;
use App\Support\ActivityMetadata;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use Throwable;

class ActivityLogger
{
    /**
     * Persist an activity record without opening or committing a transaction.
     *
     * Callers that require atomicity with a business mutation must invoke this
     * method inside the transaction that owns that mutation. Authentication
     * callers may use recordSafely() instead.
     */
    public function record(
        string $action,
        ?User $actor,
        ?string $targetType,
        ?int $targetId,
        array $metadata = [],
        ?string $connection = null,
    ): ActivityLog {
        $this->assertKnownAction($action);
        $this->assertTarget($targetType, $targetId);
        ActivityMetadata::validate($action, $metadata);

        $connection = $connection ?: $this->connectionName($actor);

        if ($actor !== null) {
            $actorConnection = $actor->getConnectionName() ?: $connection;

            if ($actorConnection !== $connection) {
                throw new InvalidArgumentException(
                    'Activity actor and activity log must use the same database connection.'
                );
            }
        }

        $log = new ActivityLog;
        $log->setConnection($connection);
        $log->fill([
            'actor_id' => $actor?->getKey(),
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'metadata' => $metadata === [] ? null : $metadata,
            'created_at' => now(),
        ]);
        $log->save();

        return $log;
    }

    /**
     * Best-effort variant for authentication events. Logging failures are
     * reported to the application log and never surface to the API client.
     */
    public function recordSafely(
        string $action,
        ?User $actor,
        ?string $targetType,
        ?int $targetId,
        array $metadata = [],
        ?string $connection = null,
    ): ?ActivityLog {
        try {
            return $this->record($action, $actor, $targetType, $targetId, $metadata, $connection);
        } catch (Throwable $exception) {
            try {
                report($exception);
            } catch (Throwable) {
                // Best-effort logging must never affect authentication.
            }

            return null;
        }
    }

    public function connectionName(?User $actor = null): string
    {
        return $actor?->getConnectionName()
            ?: ((new User)->getConnectionName() ?: DB::getDefaultConnection());
    }

    private function assertKnownAction(string $action): void
    {
        if (! in_array($action, ActivityAction::values(), true)) {
            throw new InvalidArgumentException("Unknown activity action [{$action}].");
        }
    }

    private function assertTarget(?string $targetType, ?int $targetId): void
    {
        if (($targetType === null) !== ($targetId === null)) {
            throw new InvalidArgumentException(
                'Activity target type and target id must both be provided or both be null.'
            );
        }

        if ($targetType !== null && ! in_array($targetType, ActivityLog::targetTypes(), true)) {
            throw new InvalidArgumentException("Unsupported activity target type [{$targetType}].");
        }
    }
}
