<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Transaction;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;

class ReceiptController extends Controller
{
    /**
     * Endpoint konfigurasi toko agar preview frontend dan PDF backend
     * memakai sumber tunggal yang sama (config/pos.php).
     */
    public function storeConfig()
    {
        return response()->json([
            'store' => [
                'name' => config('pos.store.name', config('app.name')),
                'address' => config('pos.store.address', ''),
                'phone' => config('pos.store.phone', ''),
            ],
        ]);
    }

    public function downloadPdf(Request $request, $id)
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if (isset($user->is_active) && ! $user->is_active) {
            return response()->json(['message' => 'Account is inactive.'], 403);
        }

        $validated = $request->validate([
            'paper_size' => ['nullable', 'string', 'in:58mm,80mm'],
            'reprint' => ['nullable', 'boolean'],
        ]);

        $paperSize = $validated['paper_size'] ?? '80mm';
        $isReprint = filter_var(
            $request->query('reprint', $validated['reprint'] ?? false),
            FILTER_VALIDATE_BOOLEAN
        );

        $transaction = Transaction::with(['items.product', 'user'])->find($id);

        if (! $transaction) {
            return response()->json(['message' => 'Transaction not found.'], 404);
        }

        $role = strtolower((string) ($user->role ?? ''));
        $isOwner = $role === 'owner';

        if (! $isOwner) {
            $ownerId = $transaction->user_id ?? $transaction->cashier_id;
            if ($ownerId === null || (int) $ownerId !== (int) $user->id) {
                return response()->json(['message' => 'Forbidden.'], 403);
            }
        }

        $store = [
            'name' => config('pos.store.name', config('app.name')),
            'address' => config('pos.store.address', ''),
            'phone' => config('pos.store.phone', ''),
        ];

        $cashierName = $transaction->cashier_name
            ?? data_get($transaction, 'user.name')
            ?? data_get($transaction, 'cashier.name')
            ?? '-';

        // Keputusan desain: tabel transaction_items belum menyimpan kolom snapshot product_name,
        // sehingga nama produk pada struk mengikuti nama katalog saat ini (product.name)
        // dengan $item->product_name hanya sebagai fallback jika tersedia.
        $items = $transaction->items->map(function ($item) {
            $productName = $item->product_name
                ?? data_get($item, 'product.name')
                ?? $item->name
                ?? 'Item';
            $qty = (int) ($item->quantity ?? $item->qty ?? 1);
            $unitPrice = (float) ($item->selling_price ?? $item->unit_price ?? $item->price ?? 0);
            $subtotal = isset($item->subtotal) ? (float) $item->subtotal : ($qty * $unitPrice);

            return [
                'product_name' => $productName,
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'subtotal' => $subtotal,
            ];
        });

        $total = (float) ($transaction->total_amount ?? $transaction->total ?? $items->sum('subtotal'));
        $paid = (float) ($transaction->amount_received ?? $transaction->paid_amount ?? $transaction->cash_received ?? $transaction->amount_paid ?? 0);
        $change = isset($transaction->change_amount)
            ? (float) $transaction->change_amount
            : (isset($transaction->change) ? (float) $transaction->change : max(0, $paid - $total));

        $transactionDate = $transaction->transaction_date ?? $transaction->created_at;
        $formattedDate = method_exists($transactionDate, 'format')
            ? $transactionDate->format('Y-m-d H:i:s')
            : (string) $transactionDate;

        $transactionCode = $transaction->transaction_number
            ?? $transaction->transaction_code
            ?? $transaction->invoice_number
            ?? ('TRX-' . $transaction->id);

        $receiptData = [
            'store' => $store,
            'transaction_code' => $transactionCode,
            'transaction_number' => $transactionCode,
            'created_at' => $formattedDate,
            'status' => strtolower((string) ($transaction->transaction_status ?? $transaction->status ?? 'completed')),
            'cashier_name' => $cashierName,
            'items' => $items,
            'total' => $total,
            'paid' => $paid,
            'change' => $change,
            'is_reprint' => $isReprint,
            'paper_size' => $paperSize,
        ];

        // 1 mm = 72 / 25.4 pt; 58mm = 164.41pt, 80mm = 226.77pt
        $widthPt = $paperSize === '58mm' ? 164.41 : 226.77;
        $heightPt = max(320, 220 + ($items->count() * 28));

        $pdf = Pdf::loadView('receipts.pdf', ['receipt' => $receiptData])
            ->setPaper([0, 0, $widthPt, $heightPt], 'portrait');

        $filename = 'struk-' . $receiptData['transaction_code'] . '-' . $paperSize . '.pdf';

        return $pdf->download($filename);
    }
}
