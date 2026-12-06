<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

class TransactionController extends Controller
{
    public function availableProducts(Request $request): JsonResponse
    {
        $query = Product::with('category')
            ->where('is_active', true)
            ->orderBy('name');

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('name', 'ilike', "%{$search}%")
                    ->orWhere('sku', 'ilike', "%{$search}%");
            });
        }

        $products = $query->get()->map(function (Product $product) {
            return [
                'id' => $product->id,
                'category_name' => $product->category?->name ?? 'Umum',
                'name' => $product->name,
                'sku' => $product->sku,
                'selling_price' => (float) $product->selling_price,
                'stock_quantity' => $product->stock_quantity,
                'unit' => $product->unit,
                'is_active' => $product->is_active,
            ];
        });

        return response()->json([
            'products' => $products,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $perPage = min(max((int) $request->input('per_page', 10), 1), 50);

        $query = Transaction::with(['user', 'items.product'])
            ->orderByDesc('transaction_date')
            ->orderByDesc('id');

        if ($user->role !== 'owner') {
            $query->where('user_id', $user->id);
        } elseif ($request->filled('cashier_id')) {
            $query->where('user_id', (int) $request->input('cashier_id'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where('transaction_number', 'ilike', "%{$search}%");
        }

        if ($request->filled('date')) {
            $query->whereDate('transaction_date', $request->input('date'));
        }

        $paginator = $query->paginate($perPage);

        $transactions = collect($paginator->items())
            ->map(fn (Transaction $tx) => $this->formatTransaction($tx))
            ->values();

        $cashiers = $user->role === 'owner'
            ? User::query()
                ->where('role', 'cashier')
                ->select('id', 'name')
                ->orderBy('name')
                ->get()
                ->map(fn (User $cashier) => [
                    'id' => $cashier->id,
                    'name' => $cashier->name,
                ])
                ->values()
            : [];

        return response()->json([
            'transactions' => $transactions,
            'cashiers' => $cashiers,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Request $request, Transaction $transaction): JsonResponse
    {
        $user = $request->user();

        if ($user->role !== 'owner' && $transaction->user_id !== $user->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses ke detail transaksi ini.',
            ], 403);
        }

        $transaction->load(['user', 'items.product']);

        return response()->json([
            'transaction' => $this->formatTransaction($transaction),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'amount_received' => ['required', 'numeric', 'min:0', 'regex:/^\d+(\.\d{1,2})?$/'],
        ], [
            'items.required' => 'Keranjang belanja tidak boleh kosong.',
            'items.min' => 'Minimal harus ada 1 item dalam transaksi.',
            'items.*.product_id.exists' => 'Produk tidak ditemukan di sistem.',
            'items.*.quantity.min' => 'Jumlah item minimal 1.',
            'amount_received.required' => 'Nominal uang diterima wajib diisi.',
            'amount_received.regex' => 'Nominal uang maksimal memiliki 2 angka di belakang koma.',
        ]);

        // Gabungkan item dengan product_id yang sama agar pengecekan stok & lock akurat
        $aggregatedQuantities = [];
        foreach ($validated['items'] as $item) {
            $pid = (int) $item['product_id'];
            $qty = (int) $item['quantity'];
            $aggregatedQuantities[$pid] = ($aggregatedQuantities[$pid] ?? 0) + $qty;
        }

        // Urutkan product_id secara ascending sebelum lockForUpdate() untuk mencegah deadlock
        ksort($aggregatedQuantities);

        $user = $request->user();
        $amountReceivedMinor = $this->toMinorUnits((string) $request->input('amount_received'));

        $transaction = DB::transaction(function () use ($aggregatedQuantities, $amountReceivedMinor, $user) {
            $productIds = array_keys($aggregatedQuantities);

            $lockedProducts = Product::whereIn('id', $productIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $totalAmountMinor = 0;
            $preparedLines = [];

            foreach ($aggregatedQuantities as $productId => $quantity) {
                /** @var Product|null $product */
                $product = $lockedProducts->get($productId);

                if (!$product || !$product->is_active) {
                    throw ValidationException::withMessages([
                        'items' => ["Produk dengan ID {$productId} tidak aktif atau tidak tersedia."],
                    ]);
                }

                if ($product->stock_quantity < $quantity) {
                    throw ValidationException::withMessages([
                        'items' => [
                            "Stok produk \"{$product->name}\" tidak mencukupi (tersisa {$product->stock_quantity} {$product->unit}).",
                        ],
                    ]);
                }

                $sellingPriceMinor = $this->toMinorUnits((string) $product->getRawOriginal('selling_price'));
                $costPriceMinor = $this->toMinorUnits((string) $product->getRawOriginal('cost_price'));
                $subtotalMinor = $sellingPriceMinor * $quantity;
                $totalAmountMinor += $subtotalMinor;

                $preparedLines[] = [
                    'product' => $product,
                    'quantity' => $quantity,
                    'selling_price_minor' => $sellingPriceMinor,
                    'cost_price_minor' => $costPriceMinor,
                    'subtotal_minor' => $subtotalMinor,
                ];
            }

            if ($amountReceivedMinor < $totalAmountMinor) {
                throw ValidationException::withMessages([
                    'amount_received' => ['Nominal uang yang diterima kurang dari total pembayaran.'],
                ]);
            }

            $changeAmountMinor = $amountReceivedMinor - $totalAmountMinor;
            $now = now();
            $transactionNumber = $this->generateConcurrencySafeTransactionNumber($now);

            $createdTx = Transaction::create([
                'transaction_number' => $transactionNumber,
                'user_id' => $user->id,
                'transaction_date' => $now,
                'total_amount' => $this->fromMinorUnits($totalAmountMinor),
                'amount_received' => $this->fromMinorUnits($amountReceivedMinor),
                'change_amount' => $this->fromMinorUnits($changeAmountMinor),
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'transaction_status' => 'completed',
            ]);

            foreach ($preparedLines as $line) {
                /** @var Product $product */
                $product = $line['product'];
                $qty = $line['quantity'];
                $stockBefore = $product->stock_quantity;
                $stockAfter = $stockBefore - $qty;

                TransactionItem::create([
                    'transaction_id' => $createdTx->id,
                    'product_id' => $product->id,
                    'quantity' => $qty,
                    'cost_price' => $this->fromMinorUnits($line['cost_price_minor']),
                    'selling_price' => $this->fromMinorUnits($line['selling_price_minor']),
                    'subtotal' => $this->fromMinorUnits($line['subtotal_minor']),
                ]);

                $product->update([
                    'stock_quantity' => $stockAfter,
                ]);

                StockMovement::create([
                    'product_id' => $product->id,
                    'user_id' => $user->id,
                    'movement_type' => 'sale',
                    'quantity' => $qty,
                    'stock_before' => $stockBefore,
                    'stock_after' => $stockAfter,
                    'reason' => "Penjualan POS ({$createdTx->transaction_number})",
                    'transaction_id' => $createdTx->id,
                    'created_at' => $now,
                ]);
            }

            return $createdTx->load(['user', 'items.product']);
        });

        return response()->json([
            'message' => 'Transaksi berhasil diproses.',
            'transaction' => $this->formatTransaction($transaction),
        ], 201);
    }

    private function generateConcurrencySafeTransactionNumber(Carbon $date): string
    {
        $dateKey = (int) $date->format('Ymd');
        $prefix = 'TRX-' . $dateKey . '-';

        // PostgreSQL advisory transaction lock per hari:
        // Menjamin serialisasi penuh bahkan ketika belum ada baris transaksi pada tanggal tersebut,
        // dan otomatis dilepas saat DB::transaction() selesai (commit/rollback).
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('SELECT pg_advisory_xact_lock(?)', [$dateKey]);
        }

        $lastTransaction = Transaction::where('transaction_number', 'like', $prefix . '%')
            ->orderByDesc('transaction_number')
            ->first();

        $nextSequence = 1;
        if ($lastTransaction) {
            $lastSequence = (int) substr($lastTransaction->transaction_number, strlen($prefix));
            $nextSequence = $lastSequence + 1;
        }

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    }

    private function toMinorUnits(string $decimalString): int
    {
        $normalized = trim($decimalString);

        if (!preg_match('/^\d+(?:\.(\d+))?$/', $normalized, $matches)) {
            throw new InvalidArgumentException("Format nominal desimal tidak valid: {$decimalString}");
        }

        $parts = explode('.', $normalized, 2);
        $wholePart = ltrim($parts[0], '0');
        $wholeUnits = $wholePart === '' ? 0 : (int) $wholePart;

        $fractionRaw = $parts[1] ?? '';
        if (strlen($fractionRaw) > 2) {
            throw new InvalidArgumentException("Nominal desimal melebihi 2 angka di belakang titik: {$decimalString}");
        }

        $fractionUnits = (int) str_pad($fractionRaw, 2, '0', STR_PAD_RIGHT);

        return ($wholeUnits * 100) + $fractionUnits;
    }

    private function fromMinorUnits(int $minorUnits): string
    {
        $whole = intdiv($minorUnits, 100);
        $cents = str_pad((string) ($minorUnits % 100), 2, '0', STR_PAD_LEFT);

        return "{$whole}.{$cents}";
    }

    private function formatTransaction(Transaction $transaction): array
    {
        return [
            'id' => $transaction->id,
            'transaction_number' => $transaction->transaction_number,
            'user_id' => $transaction->user_id,
            'cashier_name' => $transaction->user?->name ?? 'Kasir',
            'transaction_date' => $transaction->transaction_date?->format('Y-m-d H:i:s'),
            'total_amount' => (float) $transaction->total_amount,
            'amount_received' => (float) $transaction->amount_received,
            'change_amount' => (float) $transaction->change_amount,
            'payment_method' => $transaction->payment_method,
            'payment_status' => $transaction->payment_status,
            'transaction_status' => $transaction->transaction_status,
            'items' => $transaction->items->map(function (TransactionItem $item) {
                return [
                    'id' => $item->id,
                    'product_id' => $item->product_id,
                    'product_name' => $item->product?->name ?? 'Produk',
                    'sku' => $item->product?->sku ?? '-',
                    'quantity' => $item->quantity,
                    'cost_price' => (float) $item->cost_price,
                    'selling_price' => (float) $item->selling_price,
                    'subtotal' => (float) $item->subtotal,
                ];
            })->values(),
        ];
    }
}