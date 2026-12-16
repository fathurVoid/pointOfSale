<?php

use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CancellationRequestController;
use App\Http\Controllers\Api\CashierController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\StockController;
use App\Http\Controllers\Api\TransactionController;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\EnsureUserIsOwner;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:5,1');

    Route::middleware([
        'auth:sanctum',
        EnsureUserIsActive::class,
    ])->group(function () {
        Route::get('/me', [AuthController::class, 'me']);

        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

// Modul Transaksi & POS (Person 4)
Route::middleware([
    'auth:sanctum',
    EnsureUserIsActive::class,
])->group(function () {
    Route::get('/pos/products', [TransactionController::class, 'availableProducts']);
    Route::get('/pos/store-config', [ReceiptController::class, 'storeConfig']);
    Route::get('/transactions', [TransactionController::class, 'index']);
    Route::get('/transactions/{transaction}', [TransactionController::class, 'show']);
    Route::post('/transactions', [TransactionController::class, 'store']);

    Route::get('/transactions/{id}/receipt/pdf', [ReceiptController::class, 'downloadPdf'])
        ->name('transactions.receipt.pdf');

    Route::get('/cancellation-requests', [CancellationRequestController::class, 'index']);
    Route::post('/transactions/{transaction}/cancellation-requests', [CancellationRequestController::class, 'store']);

    Route::get('/categories', [CategoryController::class, 'index']);
    Route::get('/categories/{category}', [CategoryController::class, 'show']);

    Route::get('/products', [ProductController::class, 'index']);
    Route::get('/products/{product}', [ProductController::class, 'show']);

    Route::middleware(EnsureUserIsOwner::class)->group(function () {
        Route::post('/categories', [CategoryController::class, 'store']);
        Route::put('/categories/{category}', [CategoryController::class, 'update']);
        Route::patch('/categories/{category}', [CategoryController::class, 'update']);
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy']);

        Route::post('/products', [ProductController::class, 'store']);
        Route::put('/products/{product}', [ProductController::class, 'update']);
        Route::patch('/products/{product}', [ProductController::class, 'update']);
        Route::patch('/products/{product}/toggle-active', [ProductController::class, 'toggleActive']);
        Route::get('/stock-movements', [StockController::class, 'index']);
        Route::post('/products/{product}/stock-in', [StockController::class, 'stockIn']);
        Route::post('/products/{product}/stock-out', [StockController::class, 'stockOut']);
        Route::post('/products/{product}/stock-adjustment', [StockController::class, 'adjust']);
        Route::delete('/products/{product}', [ProductController::class, 'destroy']);

        Route::post('/cancellation-requests/{cancellationRequest}/approve', [CancellationRequestController::class, 'approve']);
        Route::post('/cancellation-requests/{cancellationRequest}/reject', [CancellationRequestController::class, 'reject']);

        Route::get('/cashiers', [CashierController::class, 'index']);
        Route::post('/cashiers', [CashierController::class, 'store']);
        Route::patch('/cashiers/{cashier}/deactivate', [CashierController::class, 'deactivate']);
        Route::patch('/cashiers/{cashier}/reactivate', [CashierController::class, 'reactivate']);
        Route::put('/cashiers/{cashier}/password', [CashierController::class, 'resetPassword']);

        Route::get('/activity-logs', [ActivityLogController::class, 'index']);
    });
});

// Reporting & dashboard (Person 6)
Route::middleware(['auth:sanctum', EnsureUserIsActive::class])->group(function () {
    Route::get('/dashboard', [ReportController::class, 'dashboard']);
    Route::prefix('reports')->controller(ReportController::class)->group(function () {
        Route::get('/summary', 'summary');
        Route::get('/top-products', 'topProducts');
        Route::get('/sales-by-product', 'salesByProduct');
        Route::get('/sales-by-period', 'salesByPeriod');
        Route::get('/sales-by-cashier', 'salesByCashier');
        Route::get('/stock-summary', 'stockSummary');
        Route::get('/export/{format}', 'export')->whereIn('format', ['pdf', 'xlsx', 'csv']);
    });
});
