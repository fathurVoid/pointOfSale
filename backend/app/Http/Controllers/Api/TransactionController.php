<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TransactionController extends Controller
{
    /**
     * Katalog produk aktif untuk halaman kasir (POS).
     */
    public function availableProducts(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));

        $products = Product::with('category:id,name')
            ->where('is_active', true)
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($sub) use ($search) {
                    $sub->where('name', 'ilike', "%{$search}%")
                        ->orWhere('sku', 'ilike', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->get()
            ->map(function (Product $product) {
                return [
                    'id' => $product->id,
                    'category_name' => $product->category?->name ?? 'Umum',
                    'name' => $product->name,
                    'sku' => $product->sku,
                    'selling_price' => (float) $product->selling_price,
                    'stock_quantity' => (int) $product->stock_quantity,
                    'unit' => $product->unit,
                    'is_active' => (bool) $product->is_active,
                ];
            });

        return response()->json([
            'products' => $products,
        ]);
    }

    /**
     * Daftar riwayat transaksi (Owner melihat semua, Cashier hanya miliknya sendiri).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Transaction::with(['user:id,name', 'items'])
            ->orderByDesc('transaction_date')
            ->orderByDesc('id');

        // Pembatasan role: Cashier hanya boleh melihat transaksinya sendiri
        if ($user->role !== 'owner') {
            $query->where('user_id', $user->id);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('transaction_number', 'ilike', "%{$search}%");
        }

        if ($date = $request->query('date')) {
            $query->whereDate('transaction_date', $date);
        }

        $transactions = $query->get()->map(fn (Transaction $tx) => $this->formatTransaction($tx));

        return response()->json([
            'transactions' => $transactions,
        ]);
    }

    /**
     * Detail transaksi tunggal beserta item snapshot.
     */
    public function show(Request $request, Transaction $transaction): JsonResponse
    {
        $user = $request->user();

        if ($user->role !== 'owner' && $transaction->user_id !== $user->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk melihat transaksi ini.',
            ], 403);
        }

        $transaction->load(['user:id,name', 'items']);

        return response()->json([
            'transaction' => $this->formatTransaction($transaction),
        ]);
    }

    /**
     * Proses checkout & pembayaran tunai (Atomic + Anti-overselling + Price Snapshot).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'amount_received' => ['required', 'numeric', 'min:0'],
        ]);

        $user = $request->user();

        $transaction = DB::transaction(function () use ($validated, $user) {
            $totalAmount = 0;
            $preparedItems = [];

            // Urutkan product_id agar menghindari deadlock jika ada checkout paralel
            $requestedItems = collect($validated['items'])->sortBy('product_id')->values();

            foreach ($requestedItems as $item) {
                // Kunci baris produk di database selama transaksi berlangsung
                $product = Product::where('id', $item['product_id'])
                    ->lockForUpdate()
                    ->first();

                if (! $product || ! $product->is_active) {
                    throw ValidationException::withMessages([
                        'items' => ['Salah satu produk tidak ditemukan atau sudah tidak aktif.'],
                    ]);
                }

                if ($product->stock_quantity < $item['quantity']) {
                    throw ValidationException::withMessages([
                        'items' => ["Stok \"{$product->name}\" tidak mencukupi (tersisa {$product->stock_quantity} {$product->unit})."],
                    ]);
                }

                $sellingPrice = (float) $product->selling_price;
                $costPrice = (float) $product->cost_price;
                $subtotal = $sellingPrice * $item['quantity'];
                $totalAmount += $subtotal;

                $preparedItems[] = [
                    'product' => $product,
                    'quantity' => (int) $item['quantity'],
                    'selling_price' => $sellingPrice,
                    'cost_price' => $costPrice,
                    'subtotal' => $subtotal,
                ];
            }

            $amountReceived = (float) $validated['amount_received'];

            if ($amountReceived < $totalAmount) {
                throw ValidationException::withMessages([
                    'amount_received' => ['Nominal uang yang diterima kurang dari total pembayaran.'],
                ]);
            }

            $changeAmount = $amountReceived - $totalAmount;

            // Buat nomor transaksi unik: TRX-YYYYMMDD-XXXX
            $todayPrefix = 'TRX-' . now()->format('Ymd') . '-';
            $todayCount = Transaction::where('transaction_number', 'like', $todayPrefix . '%')->count() + 1;
            $transactionNumber = $todayPrefix . str_pad((string) $todayCount, 4, '0', STR_PAD_LEFT);

            $tx = Transaction::create([
                'transaction_number' => $transactionNumber,
                'user_id' => $user->id,
                'transaction_date' => now(),
                'total_amount' => $totalAmount,
                'amount_received' => $amountReceived,
                'change_amount' => $changeAmount,
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'transaction_status' => 'completed',
            ]);

            foreach ($preparedItems as $prepared) {
                /** @var Product $product */
                $product = $prepared['product'];
                $qty = $prepared['quantity'];
                $stockBefore = (int) $product->stock_quantity;
                $stockAfter = $stockBefore - $qty;

                // Simpan snapshot harga jual & modal saat transaksi terjadi
                TransactionItem::create([
                    'transaction_id' => $tx->id,
                    'product_id' => $product->id,
                    'product_name_snapshot' => $product->name,
                    'cost_price_at_sale' => $prepared['cost_price'],
                    'selling_price_at_sale' => $prepared['selling_price'],
                    'quantity' => $qty,
                    'subtotal' => $prepared['subtotal'],
                ]);

                // Potong stok produk
                $product->update([
                    'stock_quantity' => $stockAfter,
                ]);

                // Catat audit trail pergerakan stok
                StockMovement::create([
                    'product_id' => $product->id,
                    'user_id' => $user->id,
                    'movement_type' => 'sale',
                    'quantity' => -$qty,
                    'stock_before' => $stockBefore,
                    'stock_after' => $stockAfter,
                    'reason' => "Penjualan {$tx->transaction_number}",
                    'transaction_id' => $tx->id,
                ]);
            }

            return $tx->load(['user:id,name', 'items']);
        });

        return response()->json([
            'message' => 'Transaksi berhasil diproses.',
            'transaction' => $this->formatTransaction($transaction),
        ], 201);
    }

    private function formatTransaction(Transaction $tx): array
    {
        return [
            'id' => $tx->id,
            'transaction_number' => $tx->transaction_number,
            'user_id' => $tx->user_id,
            'cashier_name' => $tx->user?->name ?? 'Unknown',
            'transaction_date' => $tx->transaction_date?->format('Y-m-d H:i:s'),
            'total_amount' => (float) $tx->total_amount,
            'amount_received' => (float) $tx->amount_received,
            'change_amount' => (float) $tx->change_amount,
            'payment_method' => $tx->payment_method,
            'payment_status' => $tx->payment_status,
            'transaction_status' => $tx->transaction_status,
            'items' => $tx->items->map(fn (TransactionItem $item) => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_name_snapshot' => $item->product_name_snapshot,
                'selling_price_at_sale' => (float) $item->selling_price_at_sale,
                'quantity' => (int) $item->quantity,
                'subtotal' => (float) $item->subtotal,
            ])->values(),
        ];
    }
}