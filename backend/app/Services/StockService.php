<?php

namespace App\Services;

use App\Models\Product;
use App\Models\StockMovement;
use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Low-level stock mutation primitive.
 *
 * Contract:
 * - Each public call runs in its own database transaction and locks one
 *   product row with lockForUpdate().
 * - Multi-product operations MUST be wrapped in one outer DB::transaction();
 *   the service's nested transaction participates through savepoints.
 * - Callers MUST process products in ascending product_id order so row locks
 *   are acquired deterministically and deadlocks are reduced.
 * - Callers are responsible for authorization, product is_active checks for
 *   sales, and transaction ownership/status validation. The service trusts the
 *   supplied user_id and transaction_id.
 * - DomainException indicates an invalid business operation and must be mapped
 *   to HTTP 422 by the controller layer. ModelNotFoundException from a missing
 *   product maps to HTTP 404.
 * - StockMovement.quantity is always a positive absolute value. Direction is
 *   expressed by movement_type and stock_before/stock_after.
 * - restoreForCancellation() is NOT idempotent. The caller must guarantee
 *   exactly-once restoration; see docs/stock-service.md.
 */
class StockService
{
    /**
     * Add stock manually. A non-blank reason is not enforced for this operation.
     */
    public function stockIn(int $productId, int $qty, string $reason, int $userId): StockMovement
    {
        return $this->apply($productId, 'stock_in', $qty, $reason, $userId);
    }

    /**
     * Remove stock manually. A non-blank reason is required.
     */
    public function stockOut(int $productId, int $qty, string $reason, int $userId): StockMovement
    {
        $this->requireReason($reason);
        return $this->apply($productId, 'stock_out', $qty, $reason, $userId);
    }

    /**
     * Set stock to an absolute value. A non-blank reason is required.
     */
    public function adjust(int $productId, int $newStock, string $reason, int $userId): StockMovement
    {
        $this->requireReason($reason);
        return $this->apply($productId, 'stock_adjustment', $newStock, $reason, $userId);
    }

    /**
     * Decrement stock for a sale and link the movement to its transaction.
     *
     * The caller MUST validate that the product is active, that the transaction
     * is valid/authorized, and wrap multi-item sales in one outer transaction.
     */
    public function decrementForSale(int $productId, int $qty, int $transactionId, int $userId, ?string $reason = null): StockMovement
    {
        return $this->apply($productId, 'sale', $qty, $reason, $userId, $transactionId);
    }

    /**
     * Restore stock for an approved cancellation and link the movement to its
     * transaction.
     *
     * This method is NOT idempotent. The caller MUST serialize the cancellation
     * approval, verify the transaction/cancellation status, and ensure each
     * sold quantity is restored exactly once. The service does not inspect
     * existing cancellation_return movements.
     */
    public function restoreForCancellation(int $productId, int $qty, int $transactionId, int $userId, ?string $reason = null): StockMovement
    {
        return $this->apply($productId, 'cancellation_return', $qty, $reason, $userId, $transactionId);
    }

    private function apply(int $productId, string $type, int $qty, ?string $reason, int $userId, ?int $transactionId = null): StockMovement
    {
        return DB::transaction(function () use ($productId, $type, $qty, $reason, $userId, $transactionId) {
            $product = Product::whereKey($productId)->lockForUpdate()->firstOrFail();

            $before = (int) $product->stock_quantity;
            $delta = StockCalculator::delta($type, $before, $qty);
            $after = $before + $delta;

            $product->update(['stock_quantity' => $after]);

            return StockMovement::create([
                'product_id' => $product->id,
                'user_id' => $userId,
                'movement_type' => $type,
                'quantity' => abs($delta), 
                'stock_before' => $before,
                'stock_after' => $after,
                'reason' => $reason,
                'transaction_id' => $transactionId,
            ]);
        });
    }

    private function requireReason(string $reason): void
    {
        if (trim($reason) === '') {
            throw new DomainException('Alasan wajib diisi.');
        }
    }
}