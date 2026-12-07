<?php

namespace Tests\Feature;

use App\Models\CancellationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use App\Services\ReportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportTest extends TestCase
{
    use RefreshDatabase;

    private function makeProduct(): Product
    {
        $category = Category::create(['name' => 'Kategori ' . uniqid()]);

        return Product::create([
            'category_id' => $category->id,
            'name' => 'Produk ' . uniqid(),
            'sku' => 'SKU-' . uniqid(),
            'cost_price' => '6000.00',
            'selling_price' => '10000.00',
            'stock_quantity' => 20,
            'unit' => 'pcs',
            'minimum_stock' => 2,
            'is_active' => true,
        ]);
    }

    private function makeTransaction(User $cashier, Product $product, string $status, string $date, int $qty): Transaction
    {
        $subtotal = 10000 * $qty;
        $transaction = Transaction::create([
            'transaction_number' => 'TRX-' . uniqid(),
            'user_id' => $cashier->id,
            'transaction_date' => $date,
            'total_amount' => $subtotal,
            'amount_received' => $subtotal,
            'change_amount' => 0,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'transaction_status' => $status,
        ]);

        TransactionItem::create([
            'transaction_id' => $transaction->id,
            'product_id' => $product->id,
            'quantity' => $qty,
            'cost_price' => '6000.00',
            'selling_price' => '10000.00',
            'subtotal' => $subtotal,
        ]);

        return $transaction;
    }

    public function test_summary_uses_historical_prices_and_excludes_cancelled_transactions(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->makeProduct();

        $this->makeTransaction($cashier, $product, 'completed', '2026-12-01 10:00:00', 2);
        // Pending cancellation tetap dihitung selama transaction_status masih completed.
        $pendingTransaction = $this->makeTransaction($cashier, $product, 'completed', '2026-12-02 10:00:00', 1);
        CancellationRequest::create([
            'transaction_id' => $pendingTransaction->id,
            'requested_by' => $cashier->id,
            'reason' => 'Salah input item',
            'status' => 'pending',
            'requested_at' => '2026-12-02 10:05:00',
        ]);
        $this->makeTransaction($cashier, $product, 'cancelled', '2026-12-03 10:00:00', 5);

        $summary = app(ReportService::class)->summary();

        $this->assertSame(30000.0, $summary['total_sales']);
        $this->assertSame(2, $summary['total_transactions']);
        $this->assertSame(15000.0, $summary['average_transaction']);
        $this->assertSame(12000.0, $summary['gross_profit']);
        $product->update(['cost_price'=>9000,'selling_price'=>20000]);
        $this->assertSame(12000.0, app(ReportService::class)->summary()['gross_profit']);
        $this->assertSame(20000.0, app(ReportService::class)->summary(['start_date'=>'2026-12-01','end_date'=>'2026-12-01'])['total_sales']);
    }

    public function test_cashier_summary_is_limited_to_own_transactions_and_owner_reports_are_forbidden(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $otherCashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->makeProduct();

        $this->makeTransaction($cashier, $product, 'completed', '2026-12-01 10:00:00', 2);
        $this->makeTransaction($otherCashier, $product, 'completed', '2026-12-01 11:00:00', 4);

        $this->actingAs($cashier)
            ->getJson('/api/reports/summary')
            ->assertForbidden();

        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-12-01 12:00:00'));
        $this->actingAs($cashier)->getJson('/api/dashboard')->assertOk()
            ->assertJsonPath('data.summary.total_sales', 20000)
            ->assertJsonPath('data.summary.total_transactions', 1)
            ->assertJsonMissingPath('data.summary.gross_profit');

        $this->actingAs($cashier)
            ->getJson('/api/reports/top-products')
            ->assertForbidden();
    }

    public function test_owner_can_access_reporting_endpoints(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);

        $this->actingAs($owner)
            ->getJson('/api/reports/sales-by-period')
            ->assertOk();

        $this->actingAs($owner)
            ->getJson('/api/reports/stock-summary')
            ->assertOk();
    }
}
