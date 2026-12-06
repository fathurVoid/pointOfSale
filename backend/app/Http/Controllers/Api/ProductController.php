<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $isOwner = $request->user()?->role === 'owner';
        $query = Product::query()->with('category:id,name');

        if (! $isOwner) {
            $query->where('is_active', true);
        } else {
            $status = (string) $request->query('status', 'all');

            if ($status === 'active') {
                $query->where('is_active', true);
            } elseif ($status === 'archived' || $status === 'inactive') {
                $query->where('is_active', false);
            }
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->query('category_id'));
        }

        if ($request->boolean('low_stock')) {
            $query->where('is_active', true)
                ->whereColumn('stock_quantity', '<=', 'minimum_stock');
        }

        if ($request->filled('search')) {
            $term = '%' . mb_strtolower(trim((string) $request->query('search'))) . '%';
            $query->where(function ($subQuery) use ($term) {
                $subQuery->whereRaw('LOWER(name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(sku) LIKE ?', [$term]);
            });
        }

        $products = $query
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get();

        $meta = [
            'active' => Product::where('is_active', true)->count(),
            'low_stock' => Product::where('is_active', true)
                ->whereColumn('stock_quantity', '<=', 'minimum_stock')
                ->count(),
        ];

        if ($isOwner) {
            $meta['archived'] = Product::where('is_active', false)->count();
            $meta['total'] = Product::count();
        }

        return response()->json([
            'data' => $products,
            'meta' => $meta,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->has('name') && is_string($request->input('name'))) {
            $request->merge(['name' => trim($request->input('name'))]);
        }

        if ($request->has('sku') && is_string($request->input('sku'))) {
            $request->merge(['sku' => strtoupper(trim($request->input('sku')))]);
        }

        if ($request->has('unit') && is_string($request->input('unit'))) {
            $request->merge(['unit' => trim($request->input('unit'))]);
        }

        $validated = $request->validate([
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:150'],
            'sku' => ['required', 'string', 'max:50', 'unique:products,sku'],
            'cost_price' => ['required', 'numeric', 'min:0'],
            'selling_price' => ['required', 'numeric', 'min:0'],
            'stock_quantity' => ['nullable', 'integer', 'min:0'],
            'unit' => ['required', 'string', 'max:50'],
            'minimum_stock' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $product = DB::transaction(function () use ($validated, $request) {
            $initialStock = (int) ($validated['stock_quantity'] ?? 0);

            $created = Product::create([
                'category_id' => $validated['category_id'],
                'name' => $validated['name'],
                'sku' => $validated['sku'],
                'cost_price' => $validated['cost_price'],
                'selling_price' => $validated['selling_price'],
                'stock_quantity' => $initialStock,
                'unit' => $validated['unit'],
                'minimum_stock' => (int) ($validated['minimum_stock'] ?? 0),
                'is_active' => $validated['is_active'] ?? true,
            ]);

            if ($initialStock > 0) {
                StockMovement::create([
                    'product_id' => $created->id,
                    'user_id' => $request->user()->id,
                    'movement_type' => 'stock_in',
                    'quantity' => $initialStock,
                    'stock_before' => 0,
                    'stock_after' => $initialStock,
                    'reason' => 'Stok awal produk baru',
                    'created_at' => now(),
                ]);
            }

            return $created;
        });

        $product->load('category:id,name');

        return response()->json([
            'message' => 'Produk berhasil ditambahkan.',
            'data' => $product,
        ], 201);
    }

    public function show(Request $request, Product $product): JsonResponse
    {
        if ($request->user()?->role !== 'owner' && ! $product->is_active) {
            return response()->json([
                'message' => 'Produk tidak ditemukan.',
            ], 404);
        }

        $product->load('category:id,name');

        return response()->json([
            'data' => $product,
        ]);
    }

    public function update(Request $request, Product $product): JsonResponse
    {
        if ($request->has('name') && is_string($request->input('name'))) {
            $request->merge(['name' => trim($request->input('name'))]);
        }

        if ($request->has('sku') && is_string($request->input('sku'))) {
            $request->merge(['sku' => strtoupper(trim($request->input('sku')))]);
        }

        if ($request->has('unit') && is_string($request->input('unit'))) {
            $request->merge(['unit' => trim($request->input('unit'))]);
        }

        $validated = $request->validate([
            'category_id' => ['sometimes', 'required', 'integer', 'exists:categories,id'],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'sku' => ['sometimes', 'required', 'string', 'max:50', 'unique:products,sku,' . $product->id],
            'cost_price' => ['sometimes', 'required', 'numeric', 'min:0'],
            'selling_price' => ['sometimes', 'required', 'numeric', 'min:0'],
            'unit' => ['sometimes', 'required', 'string', 'max:50'],
            'minimum_stock' => ['sometimes', 'required', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $product->update($validated);
        $product->load('category:id,name');

        return response()->json([
            'message' => 'Produk berhasil diperbarui.',
            'data' => $product,
        ]);
    }

    public function toggleActive(Product $product): JsonResponse
    {
        $product->is_active = ! $product->is_active;
        $product->save();
        $product->load('category:id,name');

        return response()->json([
            'message' => $product->is_active
                ? 'Produk berhasil diaktifkan kembali.'
                : 'Produk berhasil diarsipkan.',
            'data' => $product,
        ]);
    }

    public function destroy(Product $product): JsonResponse
    {
        if ($product->transactionItems()->exists() || $product->stockMovements()->exists()) {
            return response()->json([
                'message' => 'Produk yang sudah memiliki riwayat transaksi atau stok tidak dapat dihapus permanen. Gunakan fitur arsip produk.',
            ], 422);
        }

        $product->delete();

        return response()->json([
            'message' => 'Produk berhasil dihapus.',
        ]);
    }
}