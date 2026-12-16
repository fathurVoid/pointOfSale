<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\ActivityMetadata;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class ActivityLogService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return array{data: Collection<int, array<string, mixed>>, meta: array<string, int>}
     */
    public function paginate(array $filters): array
    {
        $perPage = (int) ($filters['per_page'] ?? 20);

        $query = ActivityLog::query()
            ->with(['actor' => fn ($actorQuery) => $actorQuery->select('id', 'name', 'email')]);

        if (! empty($filters['actor_id'])) {
            $query->where('actor_id', (int) $filters['actor_id']);
        }

        if (! empty($filters['action'])) {
            $query->where('action', (string) $filters['action']);
        }

        if (! empty($filters['target_type'])) {
            $query->where('target_type', (string) $filters['target_type']);
        }

        if (! empty($filters['target_id'])) {
            $query->where('target_id', (int) $filters['target_id']);
        }

        if (! empty($filters['start_date'])) {
            $query->where('created_at', '>=', Carbon::parse((string) $filters['start_date'])->startOfDay());
        }

        if (! empty($filters['end_date'])) {
            $query->where('created_at', '<', Carbon::parse((string) $filters['end_date'])->addDay()->startOfDay());
        }

        $paginator = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        $targetLabels = $this->targetLabels($paginator->getCollection());

        $data = $paginator->getCollection()
            ->map(fn (ActivityLog $log) => $this->formatLog($log, $targetLabels))
            ->values();

        return [
            'data' => $data,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * @param  Collection<int, ActivityLog>  $logs
     * @return array<int, string>
     */
    private function targetLabels(Collection $logs): array
    {
        $targetIds = $logs
            ->where('target_type', ActivityLog::TARGET_USER)
            ->pluck('target_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        if ($targetIds === []) {
            return [];
        }

        return User::query()
            ->whereIn('id', $targetIds)
            ->pluck('name', 'id')
            ->all();
    }

    /**
     * @param  array<int, string>  $targetLabels
     * @return array<string, mixed>
     */
    private function formatLog(ActivityLog $log, array $targetLabels): array
    {
        $actor = $log->actor;

        $target = null;

        if ($log->target_type !== null || $log->target_id !== null) {
            $target = [
                'type' => $log->target_type,
                'id' => $log->target_id,
                'label' => $this->targetLabel($log, $targetLabels),
            ];
        }

        return [
            'id' => $log->id,
            'action' => $log->action,
            'actor' => $actor === null ? null : [
                'id' => $actor->id,
                'name' => $actor->name,
                'email' => $actor->email,
            ],
            'target' => $target,
            'metadata' => ActivityMetadata::forOutput($log->action, $log->metadata),
            'created_at' => $log->created_at?->toDateTimeString(),
        ];
    }

    /**
     * @param  array<int, string>  $targetLabels
     */
    private function targetLabel(ActivityLog $log, array $targetLabels): ?string
    {
        if ($log->target_id === null) {
            return $log->target_type === null ? null : ucfirst($log->target_type);
        }

        if ($log->target_type === ActivityLog::TARGET_USER) {
            return $targetLabels[$log->target_id] ?? "User #{$log->target_id}";
        }

        $label = $log->target_type === null ? 'Target' : ucfirst($log->target_type);

        return "{$label} #{$log->target_id}";
    }
}
