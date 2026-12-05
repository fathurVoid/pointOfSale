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

    private function seedProduct(
        int $stock = 10,
        float $sellingPrice = 18000,
        float $costPrice = 10000,
        bool $isActive = true,
    ): Product {
        $category = Category::create(['name' => 'Minuman ' . uniqid()]);

        return Product::create([
            'category_id' => $category->id,
            'name' => 'Kopi Susu ' . uniqid(),
            'sku' => 'MIN-' . uniqid(),
            'cost_price' => $costPrice,
            'selling_price' => $sellingPrice,
            'stock_quantity' => $stock,
            'unit' => 'cup',
            'minimum_stock' => 2,
            'is_active' => $isActive,
        ]);
    }

    public function test_unauthenticated_and_inactive_users_cannot_access_pos_endpoints(): void
    {
        $this->getJson('/api/pos/products')->assertUnauthorized();
        $this->getJson('/api/transactions')->assertUnauthorized();
        $this->postJson('/api/transactions', [])->assertUnauthorized();

        $inactiveCashier = User::factory()->create([
            'role' => 'cashier',
            'is_active' => false,
        ]);

        $this->actingAs($inactiveCashier)
            ->withHeader('Referer', 'http://localhost:5173')
            ->getJson('/api/pos/products')
            ->assertForbidden();
    }

    public function test_cashier_can_checkout_and_records_snapshot_and_stock_movement(): void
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

        $txId = $response->json('transaction.id');

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 8,
        ]);

        $this->assertDatabaseHas('transaction_items', [
            'transaction_id' => $txId,
            'product_id' => $product->id,
            'selling_price' => '18000.00',
            'cost_price' => '10000.00',
            'quantity' => 2,
            'subtotal' => '36000.00',
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'user_id' => $cashier->id,
            'movement_type' => 'sale',
            'quantity' => 2,
            'stock_before' => 10,
            'stock_after' => 8,
            'transaction_id' => $txId,
        ]);
    }

    public function test_duplicate_product_lines_are_aggregated_and_validated_against_stock(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 3, sellingPrice: 10000, costPrice: 6000);

        // Total diminta = 2 + 2 = 4 (> stok 3) -> harus ditolak
        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 50000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 3,
        ]);

        // Total diminta = 1 + 2 = 3 (== stok 3) -> harus berhasil
        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 30000,
        ])->assertCreated()
            ->assertJsonPath('transaction.total_amount', 30000);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 0,
        ]);
    }

    public function test_checkout_rejects_inactive_products_and_rolls_back_atomically(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $activeProduct = $this->seedProduct(stock: 10, sellingPrice: 15000, isActive: true);
        $inactiveProduct = $this->seedProduct(stock: 10, sellingPrice: 20000, isActive: false);

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $activeProduct->id, 'quantity' => 2],
                ['product_id' => $inactiveProduct->id, 'quantity' => 1],
            ],
            'amount_received' => 100000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $activeProduct->id,
            'stock_quantity' => 10,
        ]);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_checkout_rolls_back_when_second_item_stock_is_insufficient(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $firstProduct = $this->seedProduct(stock: 10, sellingPrice: 15000);
        $secondProduct = $this->seedProduct(stock: 1, sellingPrice: 20000);

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $firstProduct->id, 'quantity' => 3],
                ['product_id' => $secondProduct->id, 'quantity' => 5],
            ],
            'amount_received' => 200000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $firstProduct->id,
            'stock_quantity' => 10,
        ]);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_checkout_fails_when_amount_received_is_less_than_total(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 10, sellingPrice: 20000);

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 30000,
        ])->assertUnprocessable();
    }

    public function test_sequential_checkouts_generate_unique_transaction_numbers_and_preserve_stock_integrity(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 5, sellingPrice: 10000);

        $first = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'amount_received' => 20000,
        ])->assertCreated();

        $second = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'amount_received' => 20000,
        ])->assertCreated();

        $this->assertNotEquals(
            $first->json('transaction.transaction_number'),
            $second->json('transaction.transaction_number'),
        );

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'amount_received' => 20000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 1,
        ]);
    }

    public function test_cross_cashier_isolation_owner_visibility_and_pagination(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);
        $cashierA = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $cashierB = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 20, sellingPrice: 10000);

        $txAResponse = $this->actingAs($cashierA)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        $txBResponse = $this->actingAs($cashierB)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        $txAId = $txAResponse->json('transaction.id');
        $txBId = $txBResponse->json('transaction.id');

        $this->actingAs($cashierA)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonCount(1, 'transactions')
            ->assertJsonPath('meta.total', 1);

        $this->actingAs($cashierA)->getJson("/api/transactions/{$txBId}")
            ->assertForbidden();

        $this->actingAs($owner)->getJson('/api/transactions?per_page=1&page=1')
            ->assertOk()
            ->assertJsonCount(1, 'transactions')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 2);

        $this->actingAs($owner)->getJson("/api/transactions/{$txAId}")
            ->assertOk();
    }
}