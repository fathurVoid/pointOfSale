<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CategoryAndProductApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_users_cannot_access_categories_or_products(): void
    {
        $this->getJson('/api/categories')->assertUnauthorized();
        $this->getJson('/api/products')->assertUnauthorized();
    }

    public function test_owner_can_crud_categories_and_cannot_delete_category_with_products(): void
    {
        $owner = $this->createUser('owner@pos.test', 'Owner Toko', 'owner', true);

        $createResponse = $this->actingAs($owner)
            ->postJson('/api/categories', [
                'name' => 'Minuman Dingin',
                'description' => 'Aneka minuman kemasan dingin',
            ]);

        $createResponse->assertCreated()
            ->assertJsonPath('data.name', 'Minuman Dingin')
            ->assertJsonPath('data.products_count', 0);

        $categoryId = $createResponse->json('data.id');

        $this->actingAs($owner)
            ->postJson('/api/categories', [
                'name' => 'Minuman Dingin',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->actingAs($owner)
            ->putJson("/api/categories/{$categoryId}", [
                'name' => 'Minuman Segar',
                'description' => 'Deskripsi diperbarui',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Minuman Segar');

        Product::create([
            'category_id' => $categoryId,
            'name' => 'Es Teh Botol',
            'sku' => 'MIN-101',
            'cost_price' => 2500,
            'selling_price' => 4000,
            'stock_quantity' => 10,
            'unit' => 'botol',
            'minimum_stock' => 3,
            'is_active' => true,
        ]);

        $this->actingAs($owner)
            ->deleteJson("/api/categories/{$categoryId}")
            ->assertUnprocessable();

        $emptyCategory = Category::create(['name' => 'Kategori Sementara']);

        $this->actingAs($owner)
            ->deleteJson("/api/categories/{$emptyCategory->id}")
            ->assertOk();

        $this->assertDatabaseMissing('categories', ['id' => $emptyCategory->id]);
    }

    public function test_cashier_can_read_active_catalog_but_cannot_mutate_categories_or_products(): void
    {
        $cashier = $this->createUser('cashier@pos.test', 'Kasir Toko', 'cashier', true);
        $category = Category::create(['name' => 'Makanan']);

        $activeProduct = Product::create([
            'category_id' => $category->id,
            'name' => 'Roti Cokelat',
            'sku' => 'ROT-001',
            'cost_price' => 4000,
            'selling_price' => 6000,
            'stock_quantity' => 15,
            'unit' => 'pcs',
            'minimum_stock' => 5,
            'is_active' => true,
        ]);

        $archivedProduct = Product::create([
            'category_id' => $category->id,
            'name' => 'Roti Lama',
            'sku' => 'ROT-OLD',
            'cost_price' => 3000,
            'selling_price' => 5000,
            'stock_quantity' => 2,
            'unit' => 'pcs',
            'minimum_stock' => 5,
            'is_active' => false,
        ]);

        $this->actingAs($cashier)
            ->getJson('/api/categories')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($cashier)
            ->getJson('/api/products?status=all')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $activeProduct->id);

        $this->actingAs($cashier)
            ->getJson("/api/products/{$archivedProduct->id}")
            ->assertNotFound();

        $this->actingAs($cashier)
            ->postJson('/api/categories', ['name' => 'Kategori Ilegal'])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->postJson('/api/products', [
                'category_id' => $category->id,
                'name' => 'Produk Ilegal',
                'sku' => 'ILG-001',
                'cost_price' => 1000,
                'selling_price' => 2000,
                'unit' => 'pcs',
            ])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->patchJson("/api/products/{$activeProduct->id}/toggle-active")
            ->assertForbidden();
    }

    public function test_owner_can_create_update_filter_archive_and_protect_product_history(): void
    {
        $owner = $this->createUser('owner2@pos.test', 'Owner Dua', 'owner', true);
        $cashier = $this->createUser('cashier2@pos.test', 'Kasir Dua', 'cashier', true);
        $category = Category::create(['name' => 'Kebutuhan Pokok']);

        $createRes = $this->actingAs($owner)
            ->postJson('/api/products', [
                'category_id' => $category->id,
                'name' => 'Beras Premium 5kg',
                'sku' => 'brs-001',
                'cost_price' => 62000,
                'selling_price' => 70000,
                'stock_quantity' => 8,
                'unit' => 'karung',
                'minimum_stock' => 10,
            ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.sku', 'BRS-001')
            ->assertJsonPath('data.stock_quantity', 8)
            ->assertJsonPath('data.is_active', true);

        $productId = $createRes->json('data.id');

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $productId,
            'user_id' => $owner->id,
            'movement_type' => 'stock_in',
            'quantity' => 8,
            'stock_before' => 0,
            'stock_after' => 8,
        ]);

        // Produk yang sudah punya stock_movements tidak boleh dihapus permanen
        $this->actingAs($owner)
            ->deleteJson("/api/products/{$productId}")
            ->assertUnprocessable();

        // Update detail produk
        $this->actingAs($owner)
            ->putJson("/api/products/{$productId}", [
                'name' => 'Beras Super 5kg',
                'selling_price' => 72000,
                'minimum_stock' => 10,
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Beras Super 5kg');

        // Filter low stock & search
        $this->actingAs($owner)
            ->getJson('/api/products?low_stock=1&search=brs')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $productId);

        // Arsipkan produk
        $this->actingAs($owner)
            ->patchJson("/api/products/{$productId}/toggle-active")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        // Aktifkan kembali produk
        $this->actingAs($owner)
            ->patchJson("/api/products/{$productId}/toggle-active")
            ->assertOk()
            ->assertJsonPath('data.is_active', true);

        // Produk tanpa transaksi & tanpa stok awal boleh dihapus permanen
        $draftProduct = Product::create([
            'category_id' => $category->id,
            'name' => 'Produk Draft Salah Input',
            'sku' => 'DRF-999',
            'cost_price' => 1000,
            'selling_price' => 1500,
            'stock_quantity' => 0,
            'unit' => 'pcs',
            'minimum_stock' => 0,
            'is_active' => true,
        ]);

        $this->actingAs($owner)
            ->deleteJson("/api/products/{$draftProduct->id}")
            ->assertOk();

        $this->assertDatabaseMissing('products', ['id' => $draftProduct->id]);

        // Pastikan transaksi item juga melindungi produk dari hard-delete
        $trx = Transaction::create([
            'transaction_number' => 'TRX-API-0001',
            'user_id' => $cashier->id,
            'transaction_date' => now(),
            'total_amount' => 72000,
            'amount_received' => 75000,
            'change_amount' => 3000,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'transaction_status' => 'completed',
        ]);

        TransactionItem::create([
            'transaction_id' => $trx->id,
            'product_id' => $productId,
            'quantity' => 1,
            'cost_price' => 62000,
            'selling_price' => 72000,
            'subtotal' => 72000,
        ]);

        $this->actingAs($owner)
            ->deleteJson("/api/products/{$productId}")
            ->assertUnprocessable();
    }

    private function createUser(string $email, string $name, string $role, bool $isActive): User
    {
        $user = new User();
        $user->name = $name;
        $user->email = $email;
        $user->password = Hash::make('PasswordUji1234!');
        $user->role = $role;
        $user->is_active = $isActive;
        $user->save();

        return $user;
    }
}