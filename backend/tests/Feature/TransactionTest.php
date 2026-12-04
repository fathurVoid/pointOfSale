<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TransactionTest extends TestCase
{
    use RefreshDatabase;

    private function seedProduct(int $stock = 10, float $sellingPrice = 18000, float $costPrice = 10000): Product
    {
        $category = Category::create(['name' => 'Minuman']);

        return Product::create([
            'category_id' => $category->id,
            'name' => 'Kopi Susu Gula Aren',
            'sku' => 'MIN-' . uniqid(),
            'cost_price' => $costPrice,
            'selling_price' => $sellingPrice,
            'stock_quantity' => $stock,
            'unit' => 'cup',
            'minimum_stock' => 2,
            'is_active' => true,
        ]);
    }

    public function test_cashier_can_checkout_and_reduces_stock_with_price_snapshot(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 10, sellingPrice: 18000, costPrice: 10000);

        $response = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 50000,
        ]);

        $response->assertCreated()
            ->assertJsonPath('transaction.total_amount', 36000)
            ->assertJsonPath('transaction.change_amount', 14000);

        // Pastikan stok berkurang dari 10 menjadi 8
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 8,
        ]);

        // Pastikan snapshot harga jual & modal tersimpan
        $this->assertDatabaseHas('transaction_items', [
            'product_id' => $product->id,
            'selling_price_at_sale' => 18000,
            'cost_price_at_sale' => 10000,
            'quantity' => 2,
            'subtotal' => 36000,
        ]);
    }

    public function test_checkout_fails_when_stock_is_insufficient(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 2, sellingPrice: 18000);

        $response = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 5],
            ],
            'amount_received' => 100000,
        ]);

        $response->assertUnprocessable();
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 2,
        ]);
    }

    public function test_checkout_fails_when_amount_received_is_less_than_total(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 10, sellingPrice: 20000);

        $response = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 30000,
        ]);

        $response->assertUnprocessable();
    }

    public function test_cashier_only_sees_own_transactions_while_owner_sees_all(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);
        $cashierA = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $cashierB = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 20, sellingPrice: 10000);

        $this->actingAs($cashierA)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        $this->actingAs($cashierB)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        // Cashier A hanya melihat 1 transaksi miliknya
        $this->actingAs($cashierA)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonCount(1, 'transactions');

        // Owner melihat semua (2 transaksi)
        $this->actingAs($owner)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonCount(2, 'transactions');
    }
}