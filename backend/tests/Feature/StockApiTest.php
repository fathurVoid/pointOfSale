<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private User $cashier;
    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = $this->createUser('owner.stok@pos.test', 'Owner Stok', 'owner');
        $this->cashier = $this->createUser('kasir.stok@pos.test', 'Kasir Stok', 'cashier');

        $category = Category::create(['name' => 'Kategori Uji']);

        $this->product = Product::create([
            'category_id' => $category->id,
            'name' => 'Produk API Stok',
            'sku' => 'SKU-API-1',
            'cost_price' => 1000,
            'selling_price' => 1500,
            'stock_quantity' => 10,
            'unit' => 'pcs',
            'minimum_stock' => 2,
        ]);
    }

    private function createUser(string $email, string $name, string $role): User
    {
        return User::forceCreate([
            'name' => $name,
            'email' => $email,
            'password' => 'password',
            'role' => $role,
            'is_active' => true,
        ]);
    }

    public function test_guests_and_cashiers_cannot_use_stock_endpoints(): void
    {
        $this->getJson('/api/stock-movements')->assertUnauthorized();
        $this->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 1, 'reason' => 'x'])
            ->assertUnauthorized();

        $this->actingAs($this->cashier)->getJson('/api/stock-movements')->assertForbidden();
        $this->actingAs($this->cashier)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 1, 'reason' => 'x'])
            ->assertForbidden();

        $this->assertSame(10, $this->product->fresh()->stock_quantity);
    }

    public function test_owner_can_add_stock(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 5, 'reason' => 'Barang datang'])
            ->assertCreated()
            ->assertJsonPath('data.movement_type', 'stock_in')
            ->assertJsonPath('data.quantity', 5)
            ->assertJsonPath('data.stock_before', 10)
            ->assertJsonPath('data.stock_after', 15)
            ->assertJsonPath('data.user.id', $this->owner->id);

        $this->assertSame(15, $this->product->fresh()->stock_quantity);
    }

    public function test_stock_in_requires_reason_and_positive_quantity(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 5])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 0, 'reason' => 'Uji'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->assertSame(10, $this->product->fresh()->stock_quantity);
        $this->assertSame(0, StockMovement::count());
    }

    public function test_stock_out_beyond_stock_is_rejected_and_stock_unchanged(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 11, 'reason' => 'Rusak'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->assertSame(10, $this->product->fresh()->stock_quantity);
        $this->assertSame(0, StockMovement::count());
    }

    public function test_adjustment_sets_stock_and_rejects_same_value(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 6, 'reason' => 'Hitung fisik'])
            ->assertCreated()
            ->assertJsonPath('data.movement_type', 'stock_adjustment')
            ->assertJsonPath('data.quantity', 4)
            ->assertJsonPath('data.stock_after', 6);

        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 6, 'reason' => 'Hitung ulang'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['new_stock']);

        $this->assertSame(6, $this->product->fresh()->stock_quantity);
        $this->assertSame(1, StockMovement::count());
    }

    public function test_unknown_product_returns_not_found(): void
    {
        $this->actingAs($this->owner)
            ->postJson('/api/products/999999/stock-in', ['quantity' => 1, 'reason' => 'Uji'])
            ->assertNotFound();
    }

    public function test_owner_can_filter_movement_history(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 5, 'reason' => 'Masuk'])
            ->assertCreated();
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 2, 'reason' => 'Rusak'])
            ->assertCreated();

        $this->actingAs($this->owner)
            ->getJson("/api/stock-movements?product_id={$this->product->id}&movement_type=stock_out")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.movement_type', 'stock_out')
            ->assertJsonPath('data.0.product.sku', 'SKU-API-1');

        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);
    }

    public function test_movement_history_rejects_invalid_filter(): void
    {
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?movement_type=hack')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['movement_type']);
    }
}