<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\CashierAccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CashierController extends Controller
{
    public function __construct(
        private readonly CashierAccountService $cashiers
    ) {}

    public function index(): JsonResponse
    {
        $cashiers = $this->cashiers->listCashiers()
            ->map(fn (User $cashier) => $this->formatCashier($cashier))
            ->values();

        return response()->json([
            'data' => $cashiers,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->normalizeIdentityInput($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12', 'confirmed'],
        ]);

        $cashier = $this->cashiers->create($validated, $request->user());

        return response()->json([
            'message' => 'Akun kasir berhasil dibuat.',
            'data' => $this->formatCashier($cashier),
        ], 201);
    }

    public function deactivate(Request $request, User $cashier): JsonResponse
    {
        $cashier = $this->cashiers->deactivate($cashier, $request->user());

        return response()->json([
            'message' => 'Akun kasir berhasil dinonaktifkan.',
            'data' => $this->formatCashier($cashier),
        ]);
    }

    public function reactivate(Request $request, User $cashier): JsonResponse
    {
        $cashier = $this->cashiers->reactivate($cashier, $request->user());

        return response()->json([
            'message' => 'Akun kasir berhasil diaktifkan.',
            'data' => $this->formatCashier($cashier),
        ]);
    }

    public function resetPassword(Request $request, User $cashier): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string', 'min:12', 'confirmed'],
        ]);

        $this->cashiers->resetPassword($cashier, $validated['password'], $request->user());

        return response()->json([
            'message' => 'Password kasir berhasil direset.',
        ]);
    }

    private function normalizeIdentityInput(Request $request): void
    {
        if ($request->has('name') && is_string($request->input('name'))) {
            $request->merge([
                'name' => trim($request->input('name')),
            ]);
        }

        if ($request->has('email') && is_string($request->input('email'))) {
            $request->merge([
                'email' => strtolower(trim($request->input('email'))),
            ]);
        }
    }

    private function formatCashier(User $cashier): array
    {
        return [
            'id' => $cashier->id,
            'name' => $cashier->name,
            'email' => $cashier->email,
            'role' => $cashier->role,
            'is_active' => $cashier->is_active,
            'created_at' => $cashier->created_at?->toDateTimeString(),
            'updated_at' => $cashier->updated_at?->toDateTimeString(),
        ];
    }
}
