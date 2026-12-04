<?php

namespace Tests\Feature;

use App\Models\CancellationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DemoPosSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseSchemaAndSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_core_business_tables_and_columns_exist(): void
    {
        $this->assertTrue(Schema::hasColumns('categories', [
            'id', 'name', 'description', 'created_at', 'updated_at',
        ]));

        $this->assertTrue(Schema::hasColumns('products', [
            'id', 'category_id', 'name', 'sku', 'cost_price', 'selling_price',
            'stock_quantity', 'unit', 'minimum_stock', 'is_active', 'created_at', 'updated_at',
        ]));

        $this->assertTrue(Schema::hasColumns('transactions', [
            'id', 'transaction_number', 'user_id', 'transaction_date', 'total_amount',
            'amount_received', 'change_amount', 'payment_method', 'payment_status',
            'transaction_status', 'created_at', 'updated_at',
        ]));

        $this->assertTrue(Schema::hasColumns('transaction_items', [
            'id', 'transaction_id', 'product_id', 'quantity',
            'cost_price', 'selling_price', 'subtotal', 'created_at', 'updated_at',
        ]));

        $this->assertTrue(Schema::hasColumns('stock_movements', [
            'id', 'product_id', 'user_id', 'movement_type', 'quantity',
            'stock_before', 'stock_after', 'reason', 'transaction_id', 'created_at',
        ]));

        $this->assertTrue(Schema::hasColumns('cancellation_requests', [
            'id', 'transaction_id', 'requested_by', 'approved_by', 'reason',
            'status', 'requested_at', 'reviewed_at', 'created_at', 'updated_at',
        ]));
    }

    public function test_category_cannot_be_deleted_when_products_still_reference_it(): void
    {
        $category = Category::create(['name' => 'Minuman Uji']);

        Product::create([
            'category_id' => $category->id,
            'name' => 'Air Uji',
            'sku' => 'TEST-001',
            'cost_price' => 1000,
            'selling_price' => 2000,
            'stock_quantity' => 10,
            'unit' => 'botol',
            'minimum_stock' => 2,
            'is_active' => true,
        ]);

        $this->expectException(QueryException::class);
        $category->delete();
    }

    public function test_eloquent_relationships_and_product_scopes_work(): void
    {
        $owner = $this->createUser('owner@test.local', 'Owner Test', 'owner', true);
        $cashier = $this->createUser('cashier@test.local', 'Cashier Test', 'cashier', true);

        $category = Category::create(['name' => 'Snack Uji']);

        $lowStockActive = Product::create([
            'category_id' => $category->id,
            'name' => 'Keripik Uji',
            'sku' => 'SNK-TEST-1',
            'cost_price' => 5000,
            'selling_price' => 7000,
            'stock_quantity' => 3,
            'unit' => 'bungkus',
            'minimum_stock' => 5,
            'is_active' => true,
        ]);

        $archivedProduct = Product::create([
            'category_id' => $category->id,
            'name' => 'Snack Arsip',
            'sku' => 'SNK-TEST-2',
            'cost_price' => 4000,
            'selling_price' => 6000,
            'stock_quantity' => 20,
            'unit' => 'bungkus',
            'minimum_stock' => 5,
            'is_active' => false,
        ]);

        $this->assertCount(2, $category->products);
        $this->assertTrue($lowStockActive->category->is($category));
        $this->assertCount(1, Product::active()->get());
        $this->assertTrue(Product::lowStock()->get()->contains($lowStockActive));
        $this->assertFalse(Product::lowStock()->get()->contains($archivedProduct));

        $transaction = Transaction::create([
            'transaction_number' => 'TRX-TEST-0001',
            'user_id' => $cashier->id,
            'transaction_date' => now(),
            'total_amount' => 14000,
            'amount_received' => 20000,
            'change_amount' => 6000,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'transaction_status' => 'completed',
        ]);

        $item = TransactionItem::create([
            'transaction_id' => $transaction->id,
            'product_id' => $lowStockActive->id,
            'quantity' => 2,
            'cost_price' => 5000,
            'selling_price' => 7000,
            'subtotal' => 14000,
        ]);

        $movement = StockMovement::create([
            'product_id' => $lowStockActive->id,
            'user_id' => $cashier->id,
            'movement_type' => 'sale',
            'quantity' => 2,
            'stock_before' => 5,
            'stock_after' => 3,
            'reason' => 'Penjualan uji',
            'transaction_id' => $transaction->id,
        ]);

        $cancellation = CancellationRequest::create([
            'transaction_id' => $transaction->id,
            'requested_by' => $cashier->id,
            'approved_by' => $owner->id,
            'reason' => 'Uji relasi pembatalan',
            'status' => 'rejected',
            'requested_at' => now(),
            'reviewed_at' => now(),
        ]);

        $this->assertTrue($transaction->user->is($cashier));
        $this->assertTrue($transaction->items->first()->is($item));
        $this->assertTrue($item->product->is($lowStockActive));
        $this->assertTrue($movement->transaction->is($transaction));
        $this->assertTrue($cancellation->requester->is($cashier));
        $this->assertTrue($cancellation->approver->is($owner));
    }

    public function test_demo_pos_seeder_populates_complete_data_idempotently(): void
    {
        $this->seed(DemoPosSeeder::class);
        $this->seed(DemoPosSeeder::class);

        $cashier1 = User::where('email', 'kasir1@pos.local')->first();
        $inactiveCashier = User::where('email', 'kasir.nonaktif@pos.local')->first();

        $this->assertNotNull($cashier1);
        $this->assertSame('cashier', $cashier1->role);
        $this->assertTrue($cashier1->is_active);

        $this->assertNotNull($inactiveCashier);
        $this->assertSame('cashier', $inactiveCashier->role);
        $this->assertFalse($inactiveCashier->is_active);

        $this->assertSame(5, Category::count());
        $this->assertSame(9, Product::count());
        $this->assertSame(5, Transaction::count());
        $this->assertSame(8, TransactionItem::count());
        $this->assertSame(3, CancellationRequest::count());

        $this->assertSame(
            ['cancellation_return', 'sale', 'stock_adjustment', 'stock_in', 'stock_out'],
            StockMovement::query()->distinct()->orderBy('movement_type')->pluck('movement_type')->all()
        );
    }

    public function test_demo_seeder_is_blocked_outside_local_and_testing_environments(): void
    {
        $originalEnv = $this->app['env'];

        try {
            $this->app['env'] = 'production';

            $this->seed(DatabaseSeeder::class);
            $this->seed(DemoPosSeeder::class);

            $this->assertSame(0, Category::count());
            $this->assertSame(0, Product::count());
            $this->assertSame(0, Transaction::count());
        } finally {
            $this->app['env'] = $originalEnv;
        }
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