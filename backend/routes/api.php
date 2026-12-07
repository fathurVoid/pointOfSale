<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\TransactionController;
use App\Http\Middleware\EnsureUserIsActive;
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
    Route::get('/transactions', [TransactionController::class, 'index']);
    Route::get('/transactions/{transaction}', [TransactionController::class, 'show']);
    Route::post('/transactions', [TransactionController::class, 'store']);
});
// Reporting & dashboard (Person 6)
Route::middleware(['auth:sanctum', EnsureUserIsActive::class])->group(function () {
    Route::get('/dashboard', [\App\Http\Controllers\Api\ReportController::class, 'dashboard']);
    Route::prefix('reports')->controller(\App\Http\Controllers\Api\ReportController::class)->group(function () {
        Route::get('/summary', 'summary');
        Route::get('/top-products', 'topProducts');
        Route::get('/sales-by-product', 'salesByProduct');
        Route::get('/sales-by-period', 'salesByPeriod');
        Route::get('/sales-by-cashier', 'salesByCashier');
        Route::get('/stock-summary', 'stockSummary');
        Route::get('/export/{format}', 'export')->whereIn('format', ['pdf','xlsx','csv']);
    });
});
