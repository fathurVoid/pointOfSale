<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;
use App\Services\StockService;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class StockServiceTest extends TestCase
{
    use RefreshDatabase;

    private StockService $service;
    private Product $product;
    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->service = new StockService();

        $this->user = User::forceCreate([
            'name' => 'Penguji Stok',
            'email' => 'penguji@pos.local',
            'password' => 'password',
            'role' => 'cashier',
            'is_active' => true,
        ]);

        $category = Category::create(['name' => 'Kategori Uji']);

        $this->product = Product::create([
            'category_id' => $category->id,
            'name' => 'Produk Uji',
            'sku' => 'SKU-UJI-1',
            'cost_price' => 1000,
            'selling_price' => 1500,
            'stock_quantity' => 10,
            'unit' => 'pcs',
            'minimum_stock' => 2,
        ]);
    }

    private function makeTransaction(): Transaction
    {
        return Transaction::create([
            'transaction_number' => 'TRX-UJI-'.uniqid(),
            'user_id' => $this->user->id,
            'total_amount' => 6000,
            'amount_received' => 6000,
            'change_amount' => 0,
        ]);
    }

    public function test_stock_in_increases_stock_and_is_logged(): void
    {
        $this->service->stockIn($this->product->id, 5, 'Barang datang', $this->user->id);

        $this->assertSame(15, $this->product->fresh()->stock_quantity);

        $movement = StockMovement::first();
        $this->assertSame('stock_in', $movement->movement_type);
        $this->assertSame(5, $movement->quantity);
        $this->assertSame(10, $movement->stock_before);
        $this->assertSame(15, $movement->stock_after);
    }

    public function test_stock_out_decreases_stock_and_is_logged(): void
    {
        $this->service->stockOut($this->product->id, 3, 'Barang rusak', $this->user->id);

        $this->assertSame(7, $this->product->fresh()->stock_quantity);

        $movement = StockMovement::first();
        $this->assertSame('stock_out', $movement->movement_type);
        $this->assertSame(3, $movement->quantity);
        $this->assertSame(10, $movement->stock_before);
        $this->assertSame(7, $movement->stock_after);
    }

    public function test_stock_out_beyond_available_stock_is_rejected_and_not_logged(): void
    {
        try {
            $this->service->stockOut($this->product->id, 11, 'Terlalu banyak', $this->user->id);
            $this->fail('Seharusnya melempar DomainException.');
        } catch (DomainException $e) {
            $this->assertSame(10, $this->product->fresh()->stock_quantity);
            $this->assertSame(0, StockMovement::count());
        }
    }

    public function test_adjustment_sets_stock_to_new_value_and_logs_difference(): void
    {
        $this->service->adjust($this->product->id, 6, 'Hasil hitung fisik', $this->user->id);

        $this->assertSame(6, $this->product->fresh()->stock_quantity);

        $movement = StockMovement::first();
        $this->assertSame('stock_adjustment', $movement->movement_type);
        $this->assertSame(4, $movement->quantity);
        $this->assertSame(10, $movement->stock_before);
        $this->assertSame(6, $movement->stock_after);
        $this->assertSame('Hasil hitung fisik', $movement->reason);
    }

    public function test_stock_out_without_reason_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        $this->service->stockOut($this->product->id, 1, '   ', $this->user->id);
    }

    public function test_adjustment_without_reason_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        $this->service->adjust($this->product->id, 5, '', $this->user->id);
    }

    public function test_decrement_for_sale_reduces_stock_and_links_transaction(): void
    {
        $transaction = $this->makeTransaction();

        $this->service->decrementForSale($this->product->id, 4, $transaction->id, $this->user->id);

        $this->assertSame(6, $this->product->fresh()->stock_quantity);

        $movement = StockMovement::first();
        $this->assertSame('sale', $movement->movement_type);
        $this->assertSame(4, $movement->quantity);
        $this->assertSame(10, $movement->stock_before);
        $this->assertSame(6, $movement->stock_after);
        $this->assertSame($transaction->id, $movement->transaction_id);
        $this->assertSame(1, $transaction->stockMovements()->count());
    }

    public function test_decrement_for_sale_beyond_stock_is_rejected_and_not_logged(): void
    {
        $transaction = $this->makeTransaction();

        try {
            $this->service->decrementForSale($this->product->id, 11, $transaction->id, $this->user->id);
            $this->fail('Seharusnya melempar DomainException.');
        } catch (DomainException $e) {
            $this->assertSame(10, $this->product->fresh()->stock_quantity);
            $this->assertSame(0, StockMovement::count());
        }
    }

    public function test_restore_for_cancellation_returns_stock_and_links_transaction(): void
    {
        $transaction = $this->makeTransaction();

        $this->service->decrementForSale($this->product->id, 4, $transaction->id, $this->user->id);
        $this->service->restoreForCancellation($this->product->id, 4, $transaction->id, $this->user->id, 'Dibatalkan Owner');

        $this->assertSame(10, $this->product->fresh()->stock_quantity);

        $movement = StockMovement::where('movement_type', 'cancellation_return')->first();
        $this->assertSame(4, $movement->quantity);
        $this->assertSame(6, $movement->stock_before);
        $this->assertSame(10, $movement->stock_after);
        $this->assertSame($transaction->id, $movement->transaction_id);
        $this->assertSame('Dibatalkan Owner', $movement->reason);
        $this->assertSame(2, $transaction->stockMovements()->count());
    }

    public function test_adjustment_with_same_stock_is_rejected_and_not_logged(): void
    {
        try {
            $this->service->adjust($this->product->id, 10, 'Hitung ulang', $this->user->id);
            $this->fail('Seharusnya melempar DomainException.');
        } catch (DomainException $e) {
            $this->assertSame(10, $this->product->fresh()->stock_quantity);
            $this->assertSame(0, StockMovement::count());
        }
    }

    public function test_stock_changes_roll_back_together_with_outer_transaction(): void
    {
        try {
            DB::transaction(function () {
                $transaction = $this->makeTransaction();
                $this->service->decrementForSale($this->product->id, 4, $transaction->id, $this->user->id);

                throw new RuntimeException('Gagal di langkah bisnis berikutnya.');
            });
            $this->fail('Seharusnya melempar RuntimeException.');
        } catch (RuntimeException $e) {
            $this->assertSame(10, $this->product->fresh()->stock_quantity);
            $this->assertSame(0, StockMovement::count());
            $this->assertSame(0, Transaction::count());
        }
    }

    public function test_stock_changes_commit_together_with_outer_transaction(): void
    {
        DB::transaction(function () {
            $transaction = $this->makeTransaction();
            $this->service->decrementForSale($this->product->id, 4, $transaction->id, $this->user->id);
        });

        $this->assertSame(6, $this->product->fresh()->stock_quantity);
        $this->assertSame(1, StockMovement::count());
        $this->assertSame(1, Transaction::count());
    }
}