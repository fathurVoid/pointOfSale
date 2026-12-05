<?php

namespace App\Services;

use App\Models\Product;
use App\Models\StockMovement;
use DomainException;
use Illuminate\Support\Facades\DB;

class StockService
{
    public function stockIn(int $productId, int $qty, string $reason, int $userId): StockMovement
    {
        return $this->apply($productId, 'stock_in', $qty, $reason, $userId);
    }

    public function stockOut(int $productId, int $qty, string $reason, int $userId): StockMovement
    {
        $this->requireReason($reason);
        return $this->apply($productId, 'stock_out', $qty, $reason, $userId);
    }

    public function adjust(int $productId, int $newStock, string $reason, int $userId): StockMovement
    {
        $this->requireReason($reason);
        return $this->apply($productId, 'stock_adjustment', $newStock, $reason, $userId);
    }

    public function decrementForSale(int $productId, int $qty, int $transactionId, int $userId, ?string $reason = null): StockMovement
    {
        return $this->apply($productId, 'sale', $qty, $reason, $userId, $transactionId);
    }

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