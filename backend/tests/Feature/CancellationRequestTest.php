<?php

namespace Tests\Feature;

use App\Models\CancellationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CancellationRequestTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(string $role = 'cashier', bool $isActive = true): User
    {
        return User::factory()->create([
            'role' => $role,
            'is_active' => $isActive,
        ]);
    }

    private function createCompletedTransaction(User $cashier, int $stock = 10, int $qty = 2): array
    {
        $category = Category::create([
            'name' => 'Minuman ' . uniqid(),
            'description' => 'Kategori pengujian',
        ]);

        $product = Product::create([
            'category_id' => $category->id,
            'sku' => 'SKU-' . strtoupper(uniqid()),
            'name' => 'Kopi Susu',
            'unit' => 'pcs',
            'cost_price' => '10000.00',
            'selling_price' => '18000.00',
            'stock_quantity' => $stock,
            'minimum_stock' => 0,
            'is_active' => true,
        ]);

        $total = $qty * 18000;
        $subtotal = number_format($total, 2, '.', '');
        $received = max(50000, $total);

        $transaction = Transaction::create([
            'transaction_number' => 'TRX-' . strtoupper(uniqid()),
            'user_id' => $cashier->id,
            'transaction_date' => now(),
            'total_amount' => $subtotal,
            'amount_received' => number_format($received, 2, '.', ''),
            'change_amount' => number_format($received - $total, 2, '.', ''),
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'transaction_status' => 'completed',
        ]);

        TransactionItem::create([
            'transaction_id' => $transaction->id,
            'product_id' => $product->id,
            'quantity' => $qty,
            'cost_price' => '10000.00',
            'selling_price' => '18000.00',
            'subtotal' => $subtotal,
        ]);

        return [$transaction, $product];
    }

    public function test_cashier_can_request_cancellation_for_own_transaction_and_is_blocked_for_others(): void
    {
        $cashierA = $this->createUser('cashier');
        $cashierB = $this->createUser('cashier');
        [$transactionA] = $this->createCompletedTransaction($cashierA);
        [$transactionB] = $this->createCompletedTransaction($cashierB);

        $this->actingAs($cashierA)
            ->postJson("/api/transactions/{$transactionA->id}/cancellation-requests", [
                'reason' => 'Salah input jumlah item pesanan pelanggan',
            ])
            ->assertCreated()
            ->assertJsonPath('data.transaction_id', $transactionA->id)
            ->assertJsonPath('data.status', CancellationRequest::STATUS_PENDING);

        $this->assertDatabaseHas('cancellation_requests', [
            'transaction_id' => $transactionA->id,
            'requested_by' => $cashierA->id,
            'status' => CancellationRequest::STATUS_PENDING,
        ]);

        $this->actingAs($cashierA)
            ->postJson("/api/transactions/{$transactionB->id}/cancellation-requests", [
                'reason' => 'Mencoba membatalkan transaksi kasir lain',
            ])->assertForbidden();
    }

    public function test_duplicate_pending_or_already_cancelled_transaction_request_is_rejected(): void
    {
        $cashier = $this->createUser('cashier');
        [$transaction] = $this->createCompletedTransaction($cashier);

        $this->actingAs($cashier)
            ->postJson("/api/transactions/{$transaction->id}/cancellation-requests", [
                'reason' => 'Pelanggan membatalkan pesanan sebelum disajikan',
            ])->assertCreated();

        $this->actingAs($cashier)
            ->postJson("/api/transactions/{$transaction->id}/cancellation-requests", [
                'reason' => 'Pengajuan duplikat kedua',
            ])->assertUnprocessable();
    }

    public function test_only_owner_can_approve_cancellation_and_stock_is_restored_exactly_once(): void
    {
        $cashier = $this->createUser('cashier');
        $owner = $this->createUser('owner');
        [$transaction, $product] = $this->createCompletedTransaction($cashier, stock: 8, qty: 2);

        $cancellation = CancellationRequest::create([
            'transaction_id' => $transaction->id,
            'requested_by' => $cashier->id,
            'reason' => 'Kesalahan input kasir',
            'status' => CancellationRequest::STATUS_PENDING,
            'requested_at' => now(),
        ]);

        $this->actingAs($cashier)
            ->postJson("/api/cancellation-requests/{$cancellation->id}/approve")
            ->assertForbidden();

        $this->actingAs($owner)
            ->postJson("/api/cancellation-requests/{$cancellation->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', CancellationRequest::STATUS_APPROVED)
            ->assertJsonPath('data.approved_by', $owner->id);

        $this->assertDatabaseHas('transactions', [
            'id' => $transaction->id,
            'transaction_status' => 'cancelled',
        ]);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 10,
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'transaction_id' => $transaction->id,
            'movement_type' => 'cancellation_return',
            'quantity' => 2,
        ]);

        // Approval ulang harus ditolak dan stok tidak boleh bertambah dua kali
        $this->actingAs($owner)
            ->postJson("/api/cancellation-requests/{$cancellation->id}/approve")
            ->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 10,
        ]);
    }

    public function test_owner_can_reject_cancellation_without_changing_stock(): void
    {
        $cashier = $this->createUser('cashier');
        $owner = $this->createUser('owner');
        [$transaction, $product] = $this->createCompletedTransaction($cashier, stock: 8, qty: 2);

        $cancellation = CancellationRequest::create([
            'transaction_id' => $transaction->id,
            'requested_by' => $cashier->id,
            'reason' => 'Alasan tidak valid',
            'status' => CancellationRequest::STATUS_PENDING,
            'requested_at' => now(),
        ]);

        $this->actingAs($owner)
            ->postJson("/api/cancellation-requests/{$cancellation->id}/reject")
            ->assertOk()
            ->assertJsonPath('data.status', CancellationRequest::STATUS_REJECTED)
            ->assertJsonPath('data.approved_by', $owner->id);

        $this->assertDatabaseHas('transactions', [
            'id' => $transaction->id,
            'transaction_status' => 'completed',
        ]);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 8,
        ]);
    }

    public function test_owner_can_request_and_approve_cancellation_for_any_transaction(): void
    {
        $cashier = $this->createUser('cashier');
        $owner = $this->createUser('owner');
        [$transaction, $product] = $this->createCompletedTransaction($cashier, stock: 5, qty: 3);

        $res = $this->actingAs($owner)
            ->postJson("/api/transactions/{$transaction->id}/cancellation-requests", [
                'reason' => 'Koreksi transaksi oleh owner',
            ])
            ->assertCreated();

        $reqId = $res->json('data.id');

        $this->actingAs($owner)
            ->postJson("/api/cancellation-requests/{$reqId}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', CancellationRequest::STATUS_APPROVED);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 8,
        ]);
    }

    public function test_cancellation_request_index_respects_role_visibility(): void
    {
        $cashierA = $this->createUser('cashier');
        $cashierB = $this->createUser('cashier');
        $owner = $this->createUser('owner');

        [$transactionA] = $this->createCompletedTransaction($cashierA);
        [$transactionB] = $this->createCompletedTransaction($cashierB);

        CancellationRequest::create([
            'transaction_id' => $transactionA->id,
            'requested_by' => $cashierA->id,
            'reason' => 'Permintaan Kasir A',
            'status' => CancellationRequest::STATUS_PENDING,
            'requested_at' => now(),
        ]);

        CancellationRequest::create([
            'transaction_id' => $transactionB->id,
            'requested_by' => $cashierB->id,
            'reason' => 'Permintaan Kasir B',
            'status' => CancellationRequest::STATUS_PENDING,
            'requested_at' => now(),
        ]);

        $this->actingAs($cashierA)
            ->getJson('/api/cancellation-requests')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($owner)
            ->getJson('/api/cancellation-requests')
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_whitespace_padded_short_reason_is_rejected_after_trimming(): void
    {
        $cashier = $this->createUser('cashier');
        [$transaction] = $this->createCompletedTransaction($cashier);

        $this->actingAs($cashier)
            ->postJson("/api/transactions/{$transaction->id}/cancellation-requests", [
                'reason' => '    x',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);
    }
}
