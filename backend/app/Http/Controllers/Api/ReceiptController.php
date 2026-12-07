<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Transaction;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;

class ReceiptController extends Controller
{
    public function downloadPdf(Request $request, Transaction $transaction)
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Tidak terautentikasi.');
        }

        if ($user->role === 'cashier' && (int) $transaction->user_id !== (int) $user->id) {
            abort(403, 'Anda tidak memiliki akses ke struk transaksi ini.');
        }

        $transaction->load(['items', 'user']);

        $pdf = Pdf::loadView('receipts.pdf', [
            'transaction' => $transaction,
        ])->setPaper([0, 0, 283.46, 600], 'portrait');

        return $pdf->download("struk-{$transaction->transaction_number}.pdf");
    }
}