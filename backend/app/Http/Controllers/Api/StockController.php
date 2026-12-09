<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockMovement;
use App\Services\StockService;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class StockController extends Controller
{
    public function __construct(
        private readonly StockService $stockService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $endDateRules = ['nullable', 'date'];

        // end_date hanya dibandingkan dengan start_date jika start_date dikirim.
        if ($request->filled('start_date')) {
            $endDateRules[] = 'after_or_equal:start_date';
        }

        $validated = $request->validate([
            'product_id' => ['nullable', 'integer', 'exists:products,id'],
            'movement_type' => ['nullable', 'in:stock_in,stock_out,stock_adjustment,sale,cancellation_return'],
            'start_date' => ['nullable', 'date'],
            'end_date' => $endDateRules,
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $movements = StockMovement::query()
            ->with(['product:id,name,sku', 'user:id,name'])
            ->when($validated['product_id'] ?? null, fn ($q, $v) => $q->where('product_id', $v))
            ->when($validated['movement_type'] ?? null, fn ($q, $v) => $q->where('movement_type', $v))
            ->when($validated['start_date'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '>=', $v))
            ->when($validated['end_date'] ?? null, fn ($q, $v) => $q->whereDate('created_at', '<=', $v))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate((int) ($validated['per_page'] ?? 20));

        return response()->json([
            'data' => $movements->items(),
            'meta' => [
                'current_page' => $movements->currentPage(),
                'last_page' => $movements->lastPage(),
                'per_page' => $movements->perPage(),
                'total' => $movements->total(),
            ],
        ]);
    }

    public function stockIn(Request $request, Product $product): JsonResponse
    {
        $validated = $this->validateQuantity($request);
        $this->ensureProductIsActive($product);

        return $this->perform(
            fn () => $this->stockService->stockIn(
                $product->id,
                (int) $validated['quantity'],
                $validated['reason'],
                (int) $request->user()->id,
            ),
            'quantity',
            'Stok berhasil ditambahkan.',
        );
    }

    public function stockOut(Request $request, Product $product): JsonResponse
    {
        $validated = $this->validateQuantity($request);
        $this->ensureProductIsActive($product);

        return $this->perform(
            fn () => $this->stockService->stockOut(
                $product->id,
                (int) $validated['quantity'],
                $validated['reason'],
                (int) $request->user()->id,
            ),
            'quantity',
            'Stok berhasil dikurangi.',
        );
    }

    public function adjust(Request $request, Product $product): JsonResponse
    {
        $validated = $request->validate([
            'new_stock' => ['required', 'integer', 'min:0', 'max:1000000'],
            'reason' => ['required', 'string', 'max:255'],
        ]);
        $this->ensureProductIsActive($product);

        return $this->perform(
            fn () => $this->stockService->adjust(
                $product->id,
                (int) $validated['new_stock'],
                $validated['reason'],
                (int) $request->user()->id,
            ),
            'new_stock',
            'Stok berhasil disesuaikan.',
        );
    }

    private function validateQuantity(Request $request): array
    {
        return $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'reason' => ['required', 'string', 'max:255'],
        ]);
    }

    private function ensureProductIsActive(Product $product): void
    {
        if (! $product->is_active) {
            throw ValidationException::withMessages([
                'product' => ['Produk diarsipkan. Aktifkan kembali produk sebelum mengubah stok.'],
            ]);
        }
    }

    private function perform(callable $operation, string $field, string $message): JsonResponse
    {
        try {
            $movement = $operation();
        } catch (DomainException $e) {
            throw ValidationException::withMessages([$field => [$e->getMessage()]]);
        }

        return response()->json([
            'message' => $message,
            'data' => $movement->refresh()->load(['product:id,name,sku', 'user:id,name']),
        ], 201);
    }
}