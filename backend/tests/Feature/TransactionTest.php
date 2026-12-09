<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TransactionTest extends TestCase
{
    use RefreshDatabase;

    private function seedProduct(
        int $stock = 10,
        float|string $sellingPrice = '18000.00',
        float|string $costPrice = '10000.00',
        bool $isActive = true,
    ): Product {
        $category = Category::create(['name' => 'Minuman ' . uniqid()]);

        return Product::create([
            'category_id' => $category->id,
            'name' => 'Kopi Susu ' . uniqid(),
            'sku' => 'MIN-' . uniqid(),
            'cost_price' => $costPrice,
            'selling_price' => $sellingPrice,
            'stock_quantity' => $stock,
            'unit' => 'cup',
            'minimum_stock' => 2,
            'is_active' => $isActive,
        ]);
    }

    public function test_unauthenticated_and_inactive_users_cannot_access_pos_endpoints(): void
    {
        $this->getJson('/api/pos/products')->assertUnauthorized();
        $this->getJson('/api/transactions')->assertUnauthorized();
        $this->postJson('/api/transactions', [])->assertUnauthorized();

        $inactiveCashier = User::factory()->create([
            'role' => 'cashier',
            'is_active' => false,
        ]);

        $this->actingAs($inactiveCashier)
            ->withHeader('Referer', 'http://localhost:5173')
            ->getJson('/api/pos/products')
            ->assertForbidden();
    }

    public function test_cashier_can_checkout_and_records_snapshot_and_stock_movement(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 10, sellingPrice: '18000.00', costPrice: '10000.00');

        $response = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 50000,
        ]);

        $response->assertCreated()
            ->assertJsonPath('transaction.total_amount', 36000)
            ->assertJsonPath('transaction.change_amount', 14000);

        $txId = $response->json('transaction.id');

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 8,
        ]);

        $this->assertDatabaseHas('transaction_items', [
            'transaction_id' => $txId,
            'product_id' => $product->id,
            'selling_price' => '18000.00',
            'cost_price' => '10000.00',
            'quantity' => 2,
            'subtotal' => '36000.00',
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'user_id' => $cashier->id,
            'movement_type' => 'sale',
            'quantity' => 2,
            'stock_before' => 10,
            'stock_after' => 8,
            'transaction_id' => $txId,
        ]);
    }

    public function test_exact_decimal_string_arithmetic_avoids_floating_point_precision_loss(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        // 19.99 * 3 = 59.97; 100.00 - 59.97 = 40.03 (rawan floating-point drift jika pakai float)
        $product = $this->seedProduct(stock: 10, sellingPrice: '19.99', costPrice: '10.10');

        $response = $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 3],
            ],
            'amount_received' => '100.00',
        ]);

        $response->assertCreated()
            ->assertJsonPath('transaction.total_amount', 59.97)
            ->assertJsonPath('transaction.change_amount', 40.03);

        $this->assertDatabaseHas('transactions', [
            'id' => $response->json('transaction.id'),
            'total_amount' => '59.97',
            'amount_received' => '100.00',
            'change_amount' => '40.03',
        ]);
    }

    public function test_duplicate_product_lines_are_aggregated_and_validated_against_stock(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 3, sellingPrice: '10000.00', costPrice: '6000.00');

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 50000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 3,
        ]);

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 30000,
        ])->assertCreated()
            ->assertJsonPath('transaction.total_amount', 30000);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'stock_quantity' => 0,
        ]);
    }

    public function test_checkout_rejects_inactive_products_and_rolls_back_atomically(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $activeProduct = $this->seedProduct(stock: 10, sellingPrice: '15000.00', isActive: true);
        $inactiveProduct = $this->seedProduct(stock: 10, sellingPrice: '20000.00', isActive: false);

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $activeProduct->id, 'quantity' => 2],
                ['product_id' => $inactiveProduct->id, 'quantity' => 1],
            ],
            'amount_received' => 100000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $activeProduct->id,
            'stock_quantity' => 10,
        ]);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_checkout_rolls_back_when_second_item_stock_is_insufficient(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $firstProduct = $this->seedProduct(stock: 10, sellingPrice: '15000.00');
        $secondProduct = $this->seedProduct(stock: 1, sellingPrice: '20000.00');

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $firstProduct->id, 'quantity' => 3],
                ['product_id' => $secondProduct->id, 'quantity' => 5],
            ],
            'amount_received' => 200000,
        ])->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $firstProduct->id,
            'stock_quantity' => 10,
        ]);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_checkout_fails_when_amount_received_is_less_than_total(): void
    {
        $cashier = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 10, sellingPrice: '20000.00');

        $this->actingAs($cashier)->postJson('/api/transactions', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'amount_received' => 30000,
        ])->assertUnprocessable();
    }

    public function test_genuine_concurrent_checkouts_on_empty_day_serialize_numbers_and_prevent_overselling(): void
    {
        // Pastikan koneksi DB utama berkomitmen ke PostgreSQL agar dua proses OS paralel melihat data yang sama
        if (DB::transactionLevel() > 0) {
            DB::commit();
        }

        try {
            $cashierA = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
            $cashierB = User::factory()->create(['role' => 'cashier', 'is_active' => true]);

            // 1) Uji 2 checkout paralel pertama pada hari kosong -> harus menghasilkan 0001 dan 0002 tanpa collision
            $multiItemProduct = $this->seedProduct(stock: 5, sellingPrice: '10000.00');

            [$resA, $resB] = $this->runParallelCheckouts(
                [$cashierA->id, $multiItemProduct->id, 1, 10000],
                [$cashierB->id, $multiItemProduct->id, 1, 10000],
            );

            $this->assertSame(201, $resA['status'], 'Worker A gagal: ' . json_encode($resA));
            $this->assertSame(201, $resB['status'], 'Worker B gagal: ' . json_encode($resB));

            $numbers = [
                $resA['body']['transaction']['transaction_number'],
                $resB['body']['transaction']['transaction_number'],
            ];
            sort($numbers);

            $today = now()->format('Ymd');
            $this->assertSame(["TRX-{$today}-0001", "TRX-{$today}-0002"], $numbers);

            // 2) Uji 2 checkout paralel memperebutkan stok terakhir (stock = 1) -> tepat 1 sukses (201) & 1 ditolak (422)
            $scarceProduct = $this->seedProduct(stock: 1, sellingPrice: '15000.00');

            [$raceA, $raceB] = $this->runParallelCheckouts(
                [$cashierA->id, $scarceProduct->id, 1, 15000],
                [$cashierB->id, $scarceProduct->id, 1, 15000],
            );

            $statuses = [$raceA['status'], $raceB['status']];
            sort($statuses);

            $this->assertSame([201, 422], $statuses);
            $this->assertDatabaseHas('products', [
                'id' => $scarceProduct->id,
                'stock_quantity' => 0,
            ]);
        } finally {
            // Bersihkan tabel karena DB::commit() melepaskan transaksi RefreshDatabase
            DB::statement('TRUNCATE TABLE stock_movements, transaction_items, transactions, products, categories, users RESTART IDENTITY CASCADE');
            DB::beginTransaction();
        }
    }

    /**
     * Menjalankan 2 proses PHP terpisah secara bersamaan yang masing-masing mem-boot Laravel
     * dan menembakkan request POST /api/transactions ke database PostgreSQL yang sama.
     */
    private function runParallelCheckouts(array $workerAArgs, array $workerBArgs): array
    {
       $workerScript = <<<'PHP'
$baseDir = $argv[6];
require $baseDir . '/vendor/autoload.php';
$app = require $baseDir . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);

[$userId, $productId, $qty, $amountReceived, $barrierFile] = array_slice($argv, 1);

// Tunggu sampai kedua worker siap di titik yang sama sebelum menembak request secara bersamaan
file_put_contents($barrierFile, 'ready', FILE_APPEND | LOCK_EX);
$deadline = microtime(true) + 5.0;
while (strlen((string) @file_get_contents($barrierFile)) < 10 && microtime(true) < $deadline) {
    usleep(5000);
}

$kernel->bootstrap();
$user = App\Models\User::findOrFail((int) $userId);

$request = Illuminate\Http\Request::create(
    '/api/transactions',
    'POST',
    [],
    [],
    [],
    [
        'HTTP_ACCEPT' => 'application/json',
        'CONTENT_TYPE' => 'application/json',
    ],
    json_encode([
        'items' => [['product_id' => (int) $productId, 'quantity' => (int) $qty]],
        'amount_received' => (int) $amountReceived,
    ])
);

$app->instance('request', $request);
Illuminate\Support\Facades\Auth::guard('sanctum')->setUser($user);
$request->setUserResolver(fn () => $user);

$response = $kernel->handle($request);
echo json_encode([
    'status' => $response->getStatusCode(),
    'body' => json_decode($response->getContent(), true),
]);
$kernel->terminate($request, $response);
PHP;

        $scriptPath = sys_get_temp_dir() . '/pos_concurrency_worker_' . uniqid() . '.php';
        $barrierPath = sys_get_temp_dir() . '/pos_concurrency_barrier_' . uniqid() . '.txt';
        file_put_contents($scriptPath, "<?php\n" . $workerScript);
        file_put_contents($barrierPath, '');

        $basePath = base_path();
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

       $cmdA = sprintf(
            'php %s %d %d %d %d %s %s',
            escapeshellarg($scriptPath),
            $workerAArgs[0],
            $workerAArgs[1],
            $workerAArgs[2],
            $workerAArgs[3],
            escapeshellarg($barrierPath),
            escapeshellarg($basePath),
        );
        $cmdB = sprintf(
            'php %s %d %d %d %d %s %s',
            escapeshellarg($scriptPath),
            $workerBArgs[0],
            $workerBArgs[1],
            $workerBArgs[2],
            $workerBArgs[3],
            escapeshellarg($barrierPath),
            escapeshellarg($basePath),
        );

        $procA = proc_open($cmdA, $descriptors, $pipesA, $basePath);
        $procB = proc_open($cmdB, $descriptors, $pipesB, $basePath);

        $outA = stream_get_contents($pipesA[1]);
        $errA = stream_get_contents($pipesA[2]);
        $outB = stream_get_contents($pipesB[1]);
        $errB = stream_get_contents($pipesB[2]);

        fclose($pipesA[0]);
        fclose($pipesA[1]);
        fclose($pipesA[2]);
        fclose($pipesB[0]);
        fclose($pipesB[1]);
        fclose($pipesB[2]);

        proc_close($procA);
        proc_close($procB);

        @unlink($scriptPath);
        @unlink($barrierPath);

        $decodedA = json_decode((string) $outA, true) ?? ['status' => 500, 'raw' => $outA, 'err' => $errA];
        $decodedB = json_decode((string) $outB, true) ?? ['status' => 500, 'raw' => $outB, 'err' => $errB];

        return [$decodedA, $decodedB];
    }

    public function test_cross_cashier_isolation_owner_visibility_pagination_and_filters(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'is_active' => true]);
        $cashierA = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $cashierB = User::factory()->create(['role' => 'cashier', 'is_active' => true]);
        $product = $this->seedProduct(stock: 20, sellingPrice: '10000.00');

        $txAResponse = $this->actingAs($cashierA)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        $txBResponse = $this->actingAs($cashierB)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'amount_received' => 10000,
        ])->assertCreated();

        $txAId = $txAResponse->json('transaction.id');
        $txBId = $txBResponse->json('transaction.id');
        $txBNumber = $txBResponse->json('transaction.transaction_number');

        $this->actingAs($cashierA)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonCount(1, 'transactions')
            ->assertJsonPath('meta.total', 1);

        $this->actingAs($cashierA)->getJson("/api/transactions/{$txBId}")
            ->assertForbidden();

        // Owner melihat semua transaksi dengan pagination (per_page=1)
        $this->actingAs($owner)->getJson('/api/transactions?per_page=1&page=1')
            ->assertOk()
            ->assertJsonCount(1, 'transactions')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 2);

        // Filter search berdasarkan nomor transaksi menemukan transaksi di halaman manapun lewat backend
        $this->actingAs($owner)->getJson("/api/transactions?search={$txBNumber}")
            ->assertOk()
            ->assertJsonCount(1, 'transactions')
            ->assertJsonPath('transactions.0.transaction_number', $txBNumber);

        // Filter date yang tidak cocok mengembalikan 0 transaksi
        $this->actingAs($owner)->getJson('/api/transactions?date=2000-01-01')
            ->assertOk()
            ->assertJsonCount(0, 'transactions')
            ->assertJsonPath('meta.total', 0);

        $this->actingAs($owner)->getJson("/api/transactions/{$txAId}")
            ->assertOk();
    }

    public function test_owner_cashier_dropdown_excludes_owners_and_includes_active_and_inactive_cashiers(): void
    {
        $owner = User::factory()->create([
            'name' => 'Owner Utama',
            'role' => 'owner',
            'is_active' => true,
        ]);
        $otherOwner = User::factory()->create([
            'name' => 'Owner Kedua',
            'role' => 'owner',
            'is_active' => true,
        ]);
        $activeCashier = User::factory()->create([
            'name' => 'Kasir Aktif',
            'role' => 'cashier',
            'is_active' => true,
        ]);
        $inactiveCashier = User::factory()->create([
            'name' => 'Kasir Nonaktif',
            'role' => 'cashier',
            'is_active' => false,
        ]);

        $this->actingAs($owner)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonCount(2, 'cashiers')
            ->assertJsonFragment(['id' => $activeCashier->id, 'name' => 'Kasir Aktif'])
            ->assertJsonFragment(['id' => $inactiveCashier->id, 'name' => 'Kasir Nonaktif'])
            ->assertJsonMissing(['id' => $owner->id, 'name' => 'Owner Utama'])
            ->assertJsonMissing(['id' => $otherOwner->id, 'name' => 'Owner Kedua']);
    }
}