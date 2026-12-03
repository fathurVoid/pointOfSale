<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

// Temporary local development health endpoint for the Vite API proxy.
// This is not a POS business endpoint and will be replaced by the API contract later.
Route::get('/api/health', function () {
    return response()->json(['status' => 'ok']);
});
