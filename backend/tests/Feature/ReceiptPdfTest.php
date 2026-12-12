<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReceiptPdfTest extends TestCase
{
    use RefreshDatabase;

    private function createSampleTransaction(User $cashier, string $status = 'completed'): array
    {
        $category = Category::create([
            'name' => 'Minuman ' . uniqid(),
        ]);

        $product = Product::create([
            'category_id' => $category->id,
            'sku' => 'SKU-' . strtoupper(uniqid()),
            'name' => 'Kopi Susu Gula Aren',
            'unit' => 'cup',
            'cost_price' => 12000,
            'selling_price' => 18000,
            'stock_quantity' => 50,
            'minimum_stock' => 5,
            'is_active' => true,
        ]);

        $transaction = Transaction::create([
            'user_id' => $cashier->id,
            'transaction_number' => 'TRX-' . strtoupper(uniqid()),
            'transaction_date' => now(),
            'total_amount' => 36000,
            'amount_received' => 50000,
            'change_amount' => 14000,
            'payment_method' => 'cash',
            'transaction_status' => $status,
        ]);

        TransactionItem::create([
            'transaction_id' => $transaction->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'quantity' => 2,
            'cost_price' => 12000,
            'selling_price' => 18000,
            'subtotal' => 36000,
        ]);

        return [$transaction->load('items.product', 'user'), $product];
    }

    private function extractTextFromPdf(string $pdfBinary): string
{
    return (new \Smalot\PdfParser\Parser())
        ->parseContent($pdfBinary)
        ->getText();
}

    public function test_guest_cannot_access_receipt_pdf(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        [$tx] = $this->createSampleTransaction($cashier);

        $this->getJson("/api/transactions/{$tx->id}/receipt/pdf")
            ->assertStatus(401);
    }

    public function test_inactive_user_cannot_access_receipt_pdf(): void
    {
        $inactiveCashier = User::factory()->create(['role' => 'cashier', 'is_active' => false]);
        [$tx] = $this->createSampleTransaction($inactiveCashier);

        $this->actingAs($inactiveCashier);

        $this->getJson("/api/transactions/{$tx->id}/receipt/pdf")
            ->assertForbidden();
    }

    public function test_cashier_cannot_access_another_cashier_receipt_pdf(): void
    {
        $cashierA = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $cashierB = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        [$tx] = $this->createSampleTransaction($cashierA);

        $this->actingAs($cashierB);

        $this->getJson("/api/transactions/{$tx->id}/receipt/pdf")
            ->assertForbidden();
    }

    public function test_owner_and_own_cashier_can_download_valid_pdf_with_expected_content(): void
    {
        config([
            'pos.store.name' => 'Kopi Nusantara POS',
            'pos.store.address' => 'Jl. Braga No. 10, Bandung',
            'pos.store.phone' => '081234567890',
        ]);

        $cashier = User::factory()->create([
            'name' => 'Budi Kasir',
            'role' => 'cashier',
            'is_active' => true,
        ]);
        $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);
        [$tx] = $this->createSampleTransaction($cashier);

        $this->actingAs($cashier);

        foreach (['58mm', '80mm'] as $size) {
            $response = $this->getJson("/api/transactions/{$tx->id}/receipt/pdf?paper_size={$size}&reprint=1");
            $response->assertOk();
            $this->assertStringContainsString('application/pdf', (string) $response->headers->get('content-type'));

            $pdfBinary = $response->getContent();
            $this->assertStringStartsWith('%PDF-', $pdfBinary);

            $pdfText = $this->extractTextFromPdf($pdfBinary);
            $this->assertStringContainsString('Kopi Nusantara POS', $pdfText);
            $this->assertStringContainsString('Budi Kasir', $pdfText);
            $this->assertStringContainsString('Kopi Susu Gula Aren', $pdfText);
            $this->assertStringContainsString('36.000', $pdfText);
            $this->assertStringContainsString('CETAK ULANG', $pdfText);
        }

        $this->actingAs($owner);
        $ownerResponse = $this->getJson("/api/transactions/{$tx->id}/receipt/pdf?paper_size=80mm");
        $ownerResponse->assertOk();
        $this->assertStringStartsWith('%PDF-', $ownerResponse->getContent());
    }

    public function test_receipt_generation_does_not_mutate_transaction_or_product_stock(): void
 {
     $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
     [$tx, $product] = $this->createSampleTransaction($cashier);

     $initialStock = $product->stock_quantity;
     $initialTotal = (float) $tx->total_amount;
     $initialStatus = $tx->transaction_status;

     $this->actingAs($cashier);
     $response = $this->getJson("/api/transactions/{$tx->id}/receipt/pdf?paper_size=80mm");
     $response->assertOk();

     $pdfText = $this->extractTextFromPdf($response->getContent());
     $this->assertStringContainsString('Kopi Susu Gula Aren', $pdfText);

     $product->refresh();
     $tx->refresh();

     $this->assertSame($initialStock, $product->stock_quantity);
     $this->assertSame($initialTotal, (float) $tx->total_amount);
     $this->assertSame($initialStatus, $tx->transaction_status);
 }

    public function test_invalid_paper_size_returns_validation_error(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        [$tx] = $this->createSampleTransaction($cashier);

        $this->actingAs($cashier);

        $this->getJson("/api/transactions/{$tx->id}/receipt/pdf?paper_size=a4")
            ->assertStatus(422);
    }

    public function test_cancelled_transaction_pdf_displays_cancelled_status(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        [$tx] = $this->createSampleTransaction($cashier, 'cancelled');

        $this->actingAs($cashier);
        $response = $this->getJson("/api/transactions/{$tx->id}/receipt/pdf?paper_size=80mm");
        $response->assertOk();

        $pdfText = $this->extractTextFromPdf($response->getContent());
        $this->assertStringContainsString('CANCELLED', $pdfText);
    }
}
