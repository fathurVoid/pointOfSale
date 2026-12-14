<?php

namespace App\Services;

use App\Models\CancellationRequest;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CancellationService
{
    public function __construct(
        private readonly StockService $stockService
    ) {}

    public function requestCancellation(Transaction $transaction, User $requester, string $reason): CancellationRequest
    {
        $normalizedReason = trim($reason);

        return DB::transaction(function () use ($transaction, $requester, $normalizedReason) {
            // Urutan lock seragam: transactions -> cancellation_requests -> products
            $lockedTransaction = Transaction::query()
                ->whereKey($transaction->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($requester->role !== 'owner' && (int) $lockedTransaction->user_id !== (int) $requester->id) {
                abort(403, 'Kasir hanya dapat mengajukan pembatalan untuk transaksi miliknya sendiri.');
            }

            if ($lockedTransaction->transaction_status === 'cancelled') {
                throw ValidationException::withMessages([
                    'transaction' => ['Transaksi yang sudah dibatalkan tidak dapat diajukan pembatalan kembali.'],
                ]);
            }

            $hasPending = CancellationRequest::query()
                ->where('transaction_id', $lockedTransaction->id)
                ->where('status', CancellationRequest::STATUS_PENDING)
                ->lockForUpdate()
                ->exists();

            if ($hasPending) {
                throw ValidationException::withMessages([
                    'transaction' => ['Masih terdapat permintaan pembatalan berstatus pending untuk transaksi ini.'],
                ]);
            }

            return CancellationRequest::create([
                'transaction_id' => $lockedTransaction->id,
                'requested_by' => $requester->id,
                'approved_by' => null,
                'reason' => $normalizedReason,
                'status' => CancellationRequest::STATUS_PENDING,
                'requested_at' => now(),
                'reviewed_at' => null,
            ]);
        });
    }

    public function approve(CancellationRequest $cancellationRequest, User $owner): CancellationRequest
    {
        if ($owner->role !== 'owner') {
            abort(403, 'Hanya Owner yang dapat menyetujui permintaan pembatalan.');
        }

        return DB::transaction(function () use ($cancellationRequest, $owner) {
            // Urutan lock seragam: transactions -> cancellation_requests -> products
            $transaction = Transaction::query()
                ->with('items')
                ->whereKey($cancellationRequest->transaction_id)
                ->lockForUpdate()
                ->firstOrFail();

            $requestRow = CancellationRequest::query()
                ->whereKey($cancellationRequest->id)
                ->where('transaction_id', $transaction->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($requestRow->status !== CancellationRequest::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'status' => ['Permintaan pembatalan ini sudah diproses sebelumnya.'],
                ]);
            }

            if ($transaction->transaction_status === 'cancelled') {
                throw ValidationException::withMessages([
                    'transaction' => ['Transaksi sudah berstatus cancelled.'],
                ]);
            }

            // Urutkan product_id secara numerik ascending agar konsisten dengan checkout
            $sortedItems = $transaction->items
                ->sortBy(fn ($item) => (int) $item->product_id)
                ->values();

            foreach ($sortedItems as $item) {
                $this->stockService->restoreForCancellation(
                    productId: (int) $item->product_id,
                    qty: (int) $item->quantity,
                    transactionId: (int) $transaction->id,
                    userId: (int) $owner->id,
                    reason: "Pembatalan transaksi {$transaction->transaction_number}: {$requestRow->reason}"
                );
            }

            $transaction->update([
                'transaction_status' => 'cancelled',
            ]);

            $requestRow->update([
                'status' => CancellationRequest::STATUS_APPROVED,
                'approved_by' => $owner->id,
                'reviewed_at' => now(),
            ]);

            return $requestRow->fresh(['transaction', 'requester:id,name,role', 'approver:id,name,role']);
        });
    }

    public function reject(CancellationRequest $cancellationRequest, User $owner): CancellationRequest
    {
        if ($owner->role !== 'owner') {
            abort(403, 'Hanya Owner yang dapat menolak permintaan pembatalan.');
        }

        return DB::transaction(function () use ($cancellationRequest, $owner) {
            // Urutan lock seragam: transactions -> cancellation_requests
            $transaction = Transaction::query()
                ->whereKey($cancellationRequest->transaction_id)
                ->lockForUpdate()
                ->firstOrFail();

            $requestRow = CancellationRequest::query()
                ->whereKey($cancellationRequest->id)
                ->where('transaction_id', $transaction->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($requestRow->status !== CancellationRequest::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'status' => ['Permintaan pembatalan ini sudah diproses sebelumnya.'],
                ]);
            }

            $requestRow->update([
                'status' => CancellationRequest::STATUS_REJECTED,
                'approved_by' => $owner->id,
                'reviewed_at' => now(),
            ]);

            return $requestRow->fresh(['transaction', 'requester:id,name,role', 'approver:id,name,role']);
        });
    }
}
