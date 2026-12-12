<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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

    private function createUser(string $email, string $name, string $role, bool $isActive = true): User
    {
        return User::forceCreate([
            'name' => $name,
            'email' => $email,
            'password' => 'password',
            'role' => $role,
            'is_active' => $isActive,
        ]);
    }

    private function insertMovement(string $createdAt, string $reason, int $before = 1): void
    {
        StockMovement::query()->insert([
            'product_id' => $this->product->id,
            'user_id' => $this->owner->id,
            'movement_type' => 'stock_in',
            'quantity' => 1,
            'stock_before' => $before,
            'stock_after' => $before + 1,
            'reason' => $reason,
            'transaction_id' => null,
            'created_at' => $createdAt,
        ]);
    }

    private function seedMovements(int $count): void
    {
        for ($i = 1; $i <= $count; $i++) {
            $this->insertMovement(
                Carbon::parse('2026-02-01 08:00:00')->addMinutes($i)->toDateTimeString(),
                'Seed '.$i,
                $i,
            );
        }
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

    public function test_inactive_owner_cannot_use_stock_endpoints(): void
    {
        $inactiveOwner = $this->createUser('owner.nonaktif@pos.test', 'Owner Nonaktif', 'owner', false);

        $this->actingAs($inactiveOwner)
            ->getJson('/api/stock-movements')
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 5, 'reason' => 'Uji'])
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 1, 'reason' => 'Uji'])
            ->assertForbidden();

        $this->actingAs($inactiveOwner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 3, 'reason' => 'Uji'])
            ->assertForbidden();

        $this->assertSame(10, $this->product->fresh()->stock_quantity);
        $this->assertSame(0, StockMovement::count());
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

    public function test_owner_can_remove_stock_and_movement_is_recorded(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 4, 'reason' => 'Barang rusak'])
            ->assertCreated()
            ->assertJsonPath('data.movement_type', 'stock_out')
            ->assertJsonPath('data.quantity', 4)
            ->assertJsonPath('data.stock_before', 10)
            ->assertJsonPath('data.stock_after', 6);

        $this->assertSame(6, $this->product->fresh()->stock_quantity);
        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $this->product->id,
            'user_id' => $this->owner->id,
            'movement_type' => 'stock_out',
            'quantity' => 4,
            'stock_before' => 10,
            'stock_after' => 6,
            'reason' => 'Barang rusak',
        ]);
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

    public function test_adjustment_can_lower_stock(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 4, 'reason' => 'Hasil stock opname'])
            ->assertCreated()
            ->assertJsonPath('data.movement_type', 'stock_adjustment')
            ->assertJsonPath('data.quantity', 6)
            ->assertJsonPath('data.stock_before', 10)
            ->assertJsonPath('data.stock_after', 4);

        $this->assertSame(4, $this->product->fresh()->stock_quantity);
    }

    public function test_adjustment_to_zero_is_allowed(): void
    {
        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 0, 'reason' => 'Stok habis'])
            ->assertCreated()
            ->assertJsonPath('data.quantity', 10)
            ->assertJsonPath('data.stock_before', 10)
            ->assertJsonPath('data.stock_after', 0);

        $this->assertSame(0, $this->product->fresh()->stock_quantity);
        $this->assertSame(1, StockMovement::count());
    }

    public function test_unknown_product_returns_not_found(): void
    {
        $this->actingAs($this->owner)
            ->postJson('/api/products/999999/stock-in', ['quantity' => 1, 'reason' => 'Uji'])
            ->assertNotFound();
    }

    public function test_archived_products_reject_stock_mutations(): void
    {
        $this->product->forceFill(['is_active' => false])->save();

        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-in", ['quantity' => 5, 'reason' => 'Uji'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['product']);

        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-out", ['quantity' => 1, 'reason' => 'Uji'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['product']);

        $this->actingAs($this->owner)
            ->postJson("/api/products/{$this->product->id}/stock-adjustment", ['new_stock' => 3, 'reason' => 'Uji'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['product']);

        $this->assertSame(10, $this->product->fresh()->stock_quantity);
        $this->assertSame(0, StockMovement::count());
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

    public function test_movement_history_pagination_and_metadata(): void
    {
        $this->seedMovements(12);

        $pageOne = $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?per_page=5&page=1')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.per_page', 5)
            ->assertJsonPath('meta.total', 12)
            ->assertJsonPath('data.0.reason', 'Seed 12');
        $this->assertCount(5, $pageOne->json('data'));

        $pageTwo = $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?per_page=5&page=2')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.total', 12)
            ->assertJsonPath('data.0.reason', 'Seed 7');
        $this->assertCount(5, $pageTwo->json('data'));

        $pageThree = $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?per_page=5&page=3')
            ->assertOk()
            ->assertJsonPath('meta.current_page', 3);
        $this->assertCount(2, $pageThree->json('data'));
    }

    public function test_per_page_is_capped_at_one_hundred(): void
    {
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['per_page']);

        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?per_page=100')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 100);
    }

    public function test_history_date_filters_work_alone_and_together(): void
    {
        $this->insertMovement('2026-01-05 10:00:00', 'Jan 5');
        $this->insertMovement('2026-01-10 10:00:00', 'Jan 10');
        $this->insertMovement('2026-01-15 10:00:00', 'Jan 15');

        // start_date saja
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?start_date=2026-01-10')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        // end_date saja
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?end_date=2026-01-10')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        // keduanya
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?start_date=2026-01-06&end_date=2026-01-12')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.reason', 'Jan 10');

        // start_date dan end_date di hari yang sama
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?start_date=2026-01-10&end_date=2026-01-10')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_history_rejects_invalid_date_range(): void
    {
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?start_date=2026-01-10&end_date=2026-01-05')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end_date']);

        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?end_date=bukan-tanggal')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end_date']);
    }

    public function test_movement_history_rejects_invalid_filter(): void
    {
        $this->actingAs($this->owner)
            ->getJson('/api/stock-movements?movement_type=hack')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['movement_type']);
    }
}