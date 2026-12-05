<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\StockService;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
}