<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class CategoryAndProductApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_users_cannot_access_categories_or_products(): void
    {
        $this->getJson('/api/categories')->assertUnauthorized();
        $this->getJson('/api/products')->assertUnauthorized();
    }

    public function test_inactive_users_cannot_access_categories_or_products(): void
    {
        $inactiveOwner = $this->createUser('inactive.owner@pos.test', 'Owner Nonaktif', 'owner', false);
        $inactiveCashier = $this->createUser('inactive.cashier@pos.test', 'Kasir Nonaktif', 'cashier', false);
        $category = Category::create(['name' => 'Minuman']);

        $this->actingAs($inactiveOwner)
            ->getJson('/api/categories')
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->postJson('/api/categories', ['name' => 'Kategori Baru'])
            ->assertForbidden();

        $this->actingAs($inactiveCashier)
            ->getJson('/api/products')
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->postJson('/api/products', [
                'category_id' => $category->id,
                'name' => 'Produk Uji',
                'sku' => 'INACT-01',
                'cost_price' => 1000,
                'selling_price' => 2000,
                'unit' => 'pcs',
            ])
            ->assertForbidden();
    }

    public function test_owner_can_crud_and_partially_update_categories_but_cannot_delete_category_with_products(): void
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

        // PUT memperbarui nama dan deskripsi
        $this->actingAs($owner)
            ->putJson("/api/categories/{$categoryId}", [
                'name' => 'Minuman Segar',
                'description' => 'Deskripsi awal',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Minuman Segar')
            ->assertJsonPath('data.description', 'Deskripsi awal');

        // PATCH hanya description tanpa mengirim name: name harus tetap utuh
        $this->actingAs($owner)
            ->patchJson("/api/categories/{$categoryId}", [
                'description' => 'Deskripsi parsial via PATCH',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Minuman Segar')
            ->assertJsonPath('data.description', 'Deskripsi parsial via PATCH');

        // PATCH hanya name tanpa mengirim description: description harus tetap utuh
        $this->actingAs($owner)
            ->patchJson("/api/categories/{$categoryId}", [
                'name' => 'Minuman Pilihan',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Minuman Pilihan')
            ->assertJsonPath('data.description', 'Deskripsi parsial via PATCH');

        // PATCH dengan name kosong tetap ditolak validasi
        $this->actingAs($owner)
            ->patchJson("/api/categories/{$categoryId}", [
                'name' => '',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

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

    public function test_cashier_can_read_active_catalog_without_archived_metadata_and_cannot_mutate_anything(): void
    {
        $cashier = $this->createUser('cashier@pos.test', 'Kasir Toko', 'cashier', true);
        $category = Category::create(['name' => 'Makanan', 'description' => 'Kategori awal']);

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

        // Cashier tidak menerima produk arsip maupun statistik archived/total pada meta
        $this->actingAs($cashier)
            ->getJson('/api/products?status=all')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $activeProduct->id)
            ->assertJsonPath('meta.active', 1)
            ->assertJsonPath('meta.low_stock', 0)
            ->assertJsonMissingPath('meta.archived')
            ->assertJsonMissingPath('meta.total');

        $this->actingAs($cashier)
            ->getJson("/api/products/{$archivedProduct->id}")
            ->assertNotFound();

        // Seluruh endpoint mutasi kategori ditolak untuk cashier
        $this->actingAs($cashier)
            ->postJson('/api/categories', ['name' => 'Kategori Ilegal'])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->putJson("/api/categories/{$category->id}", ['name' => 'Ubah PUT'])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->patchJson("/api/categories/{$category->id}", ['description' => 'Ubah PATCH'])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->deleteJson("/api/categories/{$category->id}")
            ->assertForbidden();

        // Seluruh endpoint mutasi produk ditolak untuk cashier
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
            ->putJson("/api/products/{$activeProduct->id}", ['selling_price' => 9000])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->patchJson("/api/products/{$activeProduct->id}", ['selling_price' => 9000])
            ->assertForbidden();

        $this->actingAs($cashier)
            ->patchJson("/api/products/{$activeProduct->id}/toggle-active")
            ->assertForbidden();

        $this->actingAs($cashier)
            ->deleteJson("/api/products/{$activeProduct->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('categories', ['id' => $category->id, 'name' => 'Makanan']);
        $this->assertDatabaseHas('products', ['id' => $activeProduct->id, 'selling_price' => 6000, 'is_active' => true]);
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

        // Owner menerima statistik lengkap termasuk archived dan total
        $this->actingAs($owner)
            ->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('meta.active', 1)
            ->assertJsonPath('meta.archived', 0)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.low_stock', 1);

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

    public function test_owner_can_create_product_with_zero_initial_stock_without_creating_stock_movement(): void
    {
        $owner = $this->createUser('owner.zerostock@pos.test', 'Owner Zero Stock', 'owner', true);
        $category = Category::create(['name' => 'Kategori Stok Nol']);

        $initialMovementsCount = StockMovement::count();

        $response = $this->actingAs($owner)
            ->postJson('/api/products', [
                'category_id' => $category->id,
                'name' => 'Produk Stok Awal Nol',
                'sku' => 'ZERO-001',
                'cost_price' => 4500,
                'selling_price' => 6500,
                'stock_quantity' => 0,
                'unit' => 'pcs',
                'minimum_stock' => 5,
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.sku', 'ZERO-001')
            ->assertJsonPath('data.stock_quantity', 0);

        $productId = $response->json('data.id');

        $this->assertDatabaseHas('products', [
            'id' => $productId,
            'sku' => 'ZERO-001',
            'stock_quantity' => 0,
        ]);

        $this->assertDatabaseMissing('stock_movements', [
            'product_id' => $productId,
        ]);

        $this->assertSame($initialMovementsCount, StockMovement::count());
    }

    public function test_product_creation_rolls_back_when_stock_initialization_fails(): void
    {
        $owner = $this->createUser('owner.rollback@pos.test', 'Owner Rollback', 'owner', true);
        $category = Category::create(['name' => 'Kategori Rollback']);

        // Isolasi failure injection melalui service container tanpa menyentuh event listener global model
        $this->app->instance(StockService::class, new class extends StockService
        {
            public function stockIn(int $productId, int $qty, string $reason, int $userId): StockMovement
            {
                throw new RuntimeException('Simulated stock service failure');
            }
        });

        $this->actingAs($owner)
            ->postJson('/api/products', [
                'category_id' => $category->id,
                'name' => 'Produk Gagal Stok Awal',
                'sku' => 'RBK-001',
                'cost_price' => 5000,
                'selling_price' => 8000,
                'stock_quantity' => 12,
                'unit' => 'pcs',
                'minimum_stock' => 3,
            ])
            ->assertStatus(500);

        $this->assertDatabaseMissing('products', ['sku' => 'RBK-001']);
        $this->assertSame(0, StockMovement::count());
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