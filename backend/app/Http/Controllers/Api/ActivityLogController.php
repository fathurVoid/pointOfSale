<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Services\ActivityLogService;
use App\Support\ActivityAction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActivityLogController extends Controller
{
    public function __construct(
        private readonly ActivityLogService $activityLogs
    ) {}

    public function index(Request $request): JsonResponse
    {
        $endDateRules = ['nullable', 'date'];

        if ($request->filled('start_date')) {
            $endDateRules[] = 'after_or_equal:start_date';
        }

        $validated = $request->validate([
            'actor_id' => ['nullable', 'integer', 'exists:users,id'],
            'action' => ['nullable', 'string', Rule::in(ActivityAction::values())],
            'target_type' => ['nullable', 'string', Rule::in(ActivityLog::targetTypes()), 'required_with:target_id'],
            'target_id' => ['nullable', 'integer', 'min:1'],
            'start_date' => ['nullable', 'date'],
            'end_date' => $endDateRules,
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $validated['per_page'] = (int) ($validated['per_page'] ?? 20);

        return response()->json($this->activityLogs->paginate($validated));
    }
}
