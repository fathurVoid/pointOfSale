<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CancellationRequest;
use App\Models\Transaction;
use App\Services\CancellationService;
use Illuminate\Http\Request;

class CancellationRequestController extends Controller
{
    public function __construct(
        private readonly CancellationService $cancellationService
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $status = $request->query('status');
        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        $query = CancellationRequest::query()
            ->with(['transaction', 'requester:id,name,role', 'approver:id,name,role'])
            ->latest('requested_at')
            ->latest('id');

        if ($user->role !== 'owner') {
            $query->where('requested_by', $user->id);
        }

        if (in_array($status, [
            CancellationRequest::STATUS_PENDING,
            CancellationRequest::STATUS_APPROVED,
            CancellationRequest::STATUS_REJECTED,
        ], true)) {
            $query->where('status', $status);
        }

        return response()->json($query->paginate($perPage));
    }

    public function store(Request $request, Transaction $transaction)
    {
        $request->merge([
            'reason' => trim((string) $request->input('reason', '')),
        ]);

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        $record = $this->cancellationService->requestCancellation(
            transaction: $transaction,
            requester: $request->user(),
            reason: $validated['reason']
        );

        return response()->json([
            'message' => 'Permintaan pembatalan berhasil diajukan.',
            'data' => $record->load(['transaction', 'requester:id,name,role']),
        ], 201);
    }

    public function approve(Request $request, CancellationRequest $cancellationRequest)
    {
        $record = $this->cancellationService->approve($cancellationRequest, $request->user());

        return response()->json([
            'message' => 'Permintaan pembatalan disetujui dan stok telah dikembalikan.',
            'data' => $record,
        ]);
    }

    public function reject(Request $request, CancellationRequest $cancellationRequest)
    {
        $record = $this->cancellationService->reject($cancellationRequest, $request->user());

        return response()->json([
            'message' => 'Permintaan pembatalan ditolak.',
            'data' => $record,
        ]);
    }
}
