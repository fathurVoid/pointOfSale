<?php

namespace Database\Seeders;

use App\Models\CancellationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DemoPosSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $cashier1 = User::firstOrCreate(
                ['email' => 'kasir1@pos.local'],
                [
                    'name' => 'Kasir Andi',
                    'password' => Hash::make('KasirDemo1234!'),
                    'role' => 'cashier',
                    'is_active' => true,
                ]
            );

            $cashier2 = User::firstOrCreate(
                ['email' => 'kasir2@pos.local'],
                [
                    'name' => 'Kasir Sari',
                    'password' => Hash::make('KasirDemo1234!'),
                    'role' => 'cashier',
                    'is_active' => true,
                ]
            );

            User::firstOrCreate(
                ['email' => 'kasir.nonaktif@pos.local'],
                [
                    'name' => 'Kasir Nonaktif',
                    'password' => Hash::make('KasirDemo1234!'),
                    'role' => 'cashier',
                    'is_active' => false,
                ]
            );

            $owner = User::where('role', 'owner')->first();
            $actor = $owner ?? $cashier1;

            if (! $owner) {
                $this->command?->warn('Akun Owner belum ditemukan. Jalankan "php artisan app:create-owner" untuk membuat Owner.');
            }

            $categoriesData = [
                ['name' => 'Minuman', 'description' => 'Air mineral, teh kemasan, kopi, dan minuman ringan'],
                ['name' => 'Makanan Ringan', 'description' => 'Biskuit, keripik, roti, dan camilan'],
                ['name' => 'Kebutuhan Pokok', 'description' => 'Beras, minyak goreng, gula, dan mi instan'],
                ['name' => 'Alat Tulis', 'description' => 'Pulpen, buku tulis, dan perlengkapan kantor'],
                ['name' => 'Kategori Kosong', 'description' => 'Kategori tanpa produk untuk pengujian penghapusan'],
            ];

            $categories = [];
            foreach ($categoriesData as $cat) {
                $categories[$cat['name']] = Category::firstOrCreate(
                    ['name' => $cat['name']],
                    ['description' => $cat['description']]
                );
            }

            $productsData = [
                [
                    'category' => 'Minuman',
                    'name' => 'Air Mineral Botol 600ml',
                    'sku' => 'MIN-001',
                    'cost_price' => 2200,
                    'selling_price' => 3500,
                    'stock_quantity' => 50,
                    'unit' => 'botol',
                    'minimum_stock' => 12,
                    'is_active' => true,
                ],
                [
                    'category' => 'Minuman',
                    'name' => 'Teh Melati Kotak 250ml',
                    'sku' => 'MIN-002',
                    'cost_price' => 2800,
                    'selling_price' => 4000,
                    'stock_quantity' => 6,
                    'unit' => 'kotak',
                    'minimum_stock' => 10,
                    'is_active' => true,
                ],
                [
                    'category' => 'Makanan Ringan',
                    'name' => 'Keripik Kentang Original 68g',
                    'sku' => 'SNK-001',
                    'cost_price' => 7500,
                    'selling_price' => 10000,
                    'stock_quantity' => 25,
                    'unit' => 'bungkus',
                    'minimum_stock' => 6,
                    'is_active' => true,
                ],
                [
                    'category' => 'Makanan Ringan',
                    'name' => 'Biskuit Cokelat Krim 120g',
                    'sku' => 'SNK-002',
                    'cost_price' => 6000,
                    'selling_price' => 8500,
                    'stock_quantity' => 20,
                    'unit' => 'bungkus',
                    'minimum_stock' => 5,
                    'is_active' => true,
                ],
                [
                    'category' => 'Kebutuhan Pokok',
                    'name' => 'Mi Instan Goreng 85g',
                    'sku' => 'POK-001',
                    'cost_price' => 2600,
                    'selling_price' => 3500,
                    'stock_quantity' => 45,
                    'unit' => 'bungkus',
                    'minimum_stock' => 15,
                    'is_active' => true,
                ],
                [
                    'category' => 'Kebutuhan Pokok',
                    'name' => 'Minyak Goreng Pouch 1L',
                    'sku' => 'POK-002',
                    'cost_price' => 15500,
                    'selling_price' => 18000,
                    'stock_quantity' => 4,
                    'unit' => 'pouch',
                    'minimum_stock' => 5,
                    'is_active' => true,
                ],
                [
                    'category' => 'Alat Tulis',
                    'name' => 'Pulpen Gel Hitam 0.5mm',
                    'sku' => 'ATK-001',
                    'cost_price' => 2000,
                    'selling_price' => 3500,
                    'stock_quantity' => 30,
                    'unit' => 'pcs',
                    'minimum_stock' => 10,
                    'is_active' => true,
                ],
                [
                    'category' => 'Alat Tulis',
                    'name' => 'Buku Tulis Bergaris 38 Lembar',
                    'sku' => 'ATK-002',
                    'cost_price' => 3200,
                    'selling_price' => 5000,
                    'stock_quantity' => 20,
                    'unit' => 'buku',
                    'minimum_stock' => 8,
                    'is_active' => true,
                ],
                [
                    'category' => 'Minuman',
                    'name' => 'Kopi Sachet Kemasan Lama',
                    'sku' => 'ARC-001',
                    'cost_price' => 1200,
                    'selling_price' => 2000,
                    'stock_quantity' => 3,
                    'unit' => 'sachet',
                    'minimum_stock' => 5,
                    'is_active' => false,
                ],
            ];

            $products = [];
            foreach ($productsData as $item) {
                $product = Product::firstOrCreate(
                    ['sku' => $item['sku']],
                    [
                        'category_id' => $categories[$item['category']]->id,
                        'name' => $item['name'],
                        'cost_price' => $item['cost_price'],
                        'selling_price' => $item['selling_price'],
                        'stock_quantity' => $item['stock_quantity'],
                        'unit' => $item['unit'],
                        'minimum_stock' => $item['minimum_stock'],
                        'is_active' => $item['is_active'],
                    ]
                );

                $products[$item['sku']] = $product;

                if ($product->wasRecentlyCreated && $product->stock_quantity > 0) {
                    StockMovement::create([
                        'product_id' => $product->id,
                        'user_id' => $actor->id,
                        'movement_type' => 'stock_in',
                        'quantity' => $product->stock_quantity,
                        'stock_before' => 0,
                        'stock_after' => $product->stock_quantity,
                        'reason' => 'Stok awal data demo',
                        'created_at' => now()->subDays(5),
                    ]);
                }
            }

            if (! StockMovement::where('reason', 'Sampel promosi toko')->exists()) {
                $min001 = $products['MIN-001'];
                $before = $min001->stock_quantity;
                $after = $before - 2;
                $min001->update(['stock_quantity' => $after]);

                StockMovement::create([
                    'product_id' => $min001->id,
                    'user_id' => $actor->id,
                    'movement_type' => 'stock_out',
                    'quantity' => 2,
                    'stock_before' => $before,
                    'stock_after' => $after,
                    'reason' => 'Sampel promosi toko',
                    'created_at' => now()->subDays(4),
                ]);
            }

            if (! StockMovement::where('reason', 'Stock opname mingguan (1 kemasan rusak)')->exists()) {
                $snk001 = $products['SNK-001'];
                $before = $snk001->stock_quantity;
                $after = $before - 1;
                $snk001->update(['stock_quantity' => $after]);

                StockMovement::create([
                    'product_id' => $snk001->id,
                    'user_id' => $actor->id,
                    'movement_type' => 'stock_adjustment',
                    'quantity' => 1,
                    'stock_before' => $before,
                    'stock_after' => $after,
                    'reason' => 'Stock opname mingguan (1 kemasan rusak)',
                    'created_at' => now()->subDays(4),
                ]);
            }

            $sampleTransactions = [
                [
                    'transaction_number' => 'TRX-20261201-0001',
                    'user_id' => $cashier1->id,
                    'transaction_date' => now()->subDays(3),
                    'amount_received' => 15000,
                    'transaction_status' => 'completed',
                    'items' => [
                        ['sku' => 'ARC-001', 'quantity' => 3, 'cost_price' => 1100, 'selling_price' => 1800],
                        ['sku' => 'ATK-001', 'quantity' => 2, 'cost_price' => 2000, 'selling_price' => 3500],
                    ],
                    'cancellation' => null,
                ],
                [
                    'transaction_number' => 'TRX-20261203-0002',
                    'user_id' => $cashier2->id,
                    'transaction_date' => now()->subDay(),
                    'amount_received' => 50000,
                    'transaction_status' => 'completed',
                    'items' => [
                        ['sku' => 'MIN-001', 'quantity' => 4, 'cost_price' => 2200, 'selling_price' => 3500],
                        ['sku' => 'POK-001', 'quantity' => 5, 'cost_price' => 2600, 'selling_price' => 3500],
                    ],
                    'cancellation' => null,
                ],
                [
                    'transaction_number' => 'TRX-20261204-0003',
                    'user_id' => $cashier1->id,
                    'transaction_date' => now()->subHours(3),
                    'amount_received' => 25000,
                    'transaction_status' => 'completed',
                    'items' => [
                        ['sku' => 'SNK-002', 'quantity' => 2, 'cost_price' => 6000, 'selling_price' => 8500],
                        ['sku' => 'MIN-002', 'quantity' => 1, 'cost_price' => 2800, 'selling_price' => 4000],
                    ],
                    'cancellation' => [
                        'requested_by' => $cashier1->id,
                        'approved_by' => null,
                        'reason' => 'Salah input jumlah barang oleh kasir',
                        'status' => 'pending',
                        'requested_at' => now()->subHours(2),
                        'reviewed_at' => null,
                    ],
                ],
                [
                    'transaction_number' => 'TRX-20261204-0004',
                    'user_id' => $cashier2->id,
                    'transaction_date' => now()->subHours(2),
                    'amount_received' => 20000,
                    'transaction_status' => 'cancelled',
                    'items' => [
                        ['sku' => 'POK-002', 'quantity' => 1, 'cost_price' => 15500, 'selling_price' => 18000],
                    ],
                    'cancellation' => [
                        'requested_by' => $cashier2->id,
                        'approved_by' => $owner?->id,
                        'reason' => 'Pelanggan membatalkan pembelian sebelum barang dibawa',
                        'status' => 'approved',
                        'requested_at' => now()->subMinutes(90),
                        'reviewed_at' => now()->subHour(),
                    ],
                ],
                [
                    'transaction_number' => 'TRX-20261204-0005',
                    'user_id' => $cashier1->id,
                    'transaction_date' => now()->subMinutes(45),
                    'amount_received' => 20000,
                    'transaction_status' => 'completed',
                    'items' => [
                        ['sku' => 'SNK-001', 'quantity' => 2, 'cost_price' => 7500, 'selling_price' => 10000],
                    ],
                    'cancellation' => [
                        'requested_by' => $cashier1->id,
                        'approved_by' => $owner?->id,
                        'reason' => 'Uji pengajuan pembatalan ditolak',
                        'status' => 'rejected',
                        'requested_at' => now()->subMinutes(30),
                        'reviewed_at' => now()->subMinutes(15),
                    ],
                ],
            ];

            foreach ($sampleTransactions as $trxData) {
                if (Transaction::where('transaction_number', $trxData['transaction_number'])->exists()) {
                    continue;
                }

                $totalAmount = 0;
                foreach ($trxData['items'] as $line) {
                    $totalAmount += $line['selling_price'] * $line['quantity'];
                }

                $transaction = Transaction::create([
                    'transaction_number' => $trxData['transaction_number'],
                    'user_id' => $trxData['user_id'],
                    'transaction_date' => $trxData['transaction_date'],
                    'total_amount' => $totalAmount,
                    'amount_received' => $trxData['amount_received'],
                    'change_amount' => $trxData['amount_received'] - $totalAmount,
                    'payment_method' => 'cash',
                    'payment_status' => 'paid',
                    'transaction_status' => $trxData['transaction_status'],
                ]);

                foreach ($trxData['items'] as $line) {
                    $product = $products[$line['sku']];
                    $subtotal = $line['selling_price'] * $line['quantity'];

                    TransactionItem::create([
                        'transaction_id' => $transaction->id,
                        'product_id' => $product->id,
                        'quantity' => $line['quantity'],
                        'cost_price' => $line['cost_price'],
                        'selling_price' => $line['selling_price'],
                        'subtotal' => $subtotal,
                    ]);

                    $stockBefore = $product->stock_quantity;
                    $stockAfter = $stockBefore - $line['quantity'];
                    $product->update(['stock_quantity' => $stockAfter]);

                    StockMovement::create([
                        'product_id' => $product->id,
                        'user_id' => $trxData['user_id'],
                        'movement_type' => 'sale',
                        'quantity' => $line['quantity'],
                        'stock_before' => $stockBefore,
                        'stock_after' => $stockAfter,
                        'reason' => 'Penjualan ' . $transaction->transaction_number,
                        'transaction_id' => $transaction->id,
                        'created_at' => $trxData['transaction_date'],
                    ]);

                    if ($trxData['transaction_status'] === 'cancelled') {
                        $returnBefore = $product->stock_quantity;
                        $returnAfter = $returnBefore + $line['quantity'];
                        $product->update(['stock_quantity' => $returnAfter]);

                        StockMovement::create([
                            'product_id' => $product->id,
                            'user_id' => $owner?->id ?? $trxData['user_id'],
                            'movement_type' => 'cancellation_return',
                            'quantity' => $line['quantity'],
                            'stock_before' => $returnBefore,
                            'stock_after' => $returnAfter,
                            'reason' => 'Pengembalian stok pembatalan ' . $transaction->transaction_number,
                            'transaction_id' => $transaction->id,
                            'created_at' => $trxData['cancellation']['reviewed_at'] ?? now(),
                        ]);
                    }
                }

                if ($trxData['cancellation']) {
                    CancellationRequest::create([
                        'transaction_id' => $transaction->id,
                        'requested_by' => $trxData['cancellation']['requested_by'],
                        'approved_by' => $trxData['cancellation']['approved_by'],
                        'reason' => $trxData['cancellation']['reason'],
                        'status' => $trxData['cancellation']['status'],
                        'requested_at' => $trxData['cancellation']['requested_at'],
                        'reviewed_at' => $trxData['cancellation']['reviewed_at'],
                    ]);
                }
            }
        });
    }
}