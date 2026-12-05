# Stock Service Contract

`StockCalculator` and `StockService` are low-level stock mutation primitives. They are intentionally not HTTP endpoints, authorization layers, or transaction workflows.

## Scope

The service is responsible for:

- validating movement types and quantities;
- preventing stock from becoming negative;
- locking one product row while changing its stock;
- updating `products.stock_quantity`;
- creating the matching `stock_movements` audit row.

The service is **not** responsible for:

- authentication or role authorization;
- checking whether a product is active for sales;
- checking transaction ownership or transaction status;
- managing cancellation request state;
- guaranteeing cancellation idempotency;
- exposing API routes or mapping HTTP errors.

Those responsibilities belong to the calling controller/service, which may be owned by another team member.

## Public API

| Method | Purpose | Transaction association |
|---|---|---|
| `stockIn()` | Manual stock addition | `null` |
| `stockOut()` | Manual stock removal | `null` |
| `adjust()` | Set stock to an absolute value | `null` |
| `decrementForSale()` | Decrease stock for a sale | Required `transaction_id` |
| `restoreForCancellation()` | Restore stock for an approved cancellation | Required `transaction_id` |

Note: `stockIn()` currently permits an empty reason, unlike `stockOut()` and `adjust()`, which throw `DomainException` when the reason is blank.

## Outer database transaction requirements

Each public service method starts a Laravel `DB::transaction()` and locks exactly one product row. When called inside an outer transaction, the inner call participates through a savepoint rather than committing independently.

For multi-product operations, the caller **must** wrap the entire business operation in an outer `DB::transaction()`:

```php
DB::transaction(function () use ($items, $transaction) {
    foreach ($items as $item) {
        $stockService->decrementForSale(
            $item['product_id'],
            $item['quantity'],
            $transaction->id,
            $userId,
            $reason,
        );
    }
});
```

Without the outer transaction, each item can commit independently and a later failure can leave a partially updated sale or cancellation.

## Deterministic locking order

Callers that touch multiple products must process product IDs in ascending order. This keeps row-lock acquisition deterministic and reduces deadlock risk when two requests handle the same products in different cart orders.

The service locks one row per call; it does not reorder a multi-product batch for the caller.

## Caller validation responsibilities

The caller must validate:

- **Authorization:** whether the current user may perform the operation.
- **Active product:** `decrementForSale()` does not reject inactive products. The checkout caller must enforce `is_active = true`.
- **Transaction validity:** the transaction exists, belongs to the expected user/store, and is in an appropriate status.
- **Quantity source:** cancellation quantities must come from the original `transaction_items`, not from untrusted client input.
- **Lock ordering:** multi-product operations must follow the ascending `product_id` rule above.

The service trusts the supplied `user_id` and `transaction_id`; foreign-key constraints are the final safety net.

## Exception behavior and API mapping

| Exception | Meaning | Expected controller mapping |
|---|---|---|
| `DomainException` | Invalid movement type, invalid/zero quantity, insufficient stock, blank required reason, or no-op adjustment | HTTP 422 Unprocessable Entity |
| `ModelNotFoundException` | Product ID does not exist | HTTP 404 Not Found |
| `QueryException` / other DB exceptions | Foreign-key, check-constraint, or connection failure | HTTP 500 or generic server error |

The 404 and 500 mappings above are Laravel's default exception handling behavior. `StockService` does not catch or convert these exceptions and does not implement HTTP mapping itself.

Controllers must catch `DomainException` and translate it into their existing validation response shape. Do not expose raw exception messages as successful responses.

The existing checkout uses `ValidationException` for stock errors. Any future integration must translate service exceptions to that contract rather than assuming the service throws HTTP-aware exceptions.

## Movement quantity semantics

`stock_movements.quantity` is always stored as a **positive absolute value**.

Direction is expressed by:

- `movement_type` (`stock_in`, `stock_out`, `stock_adjustment`, `sale`, `cancellation_return`);
- `stock_before` and `stock_after`.

For `stock_adjustment`, `quantity` is `abs(new_stock - old_stock)`. Reports must not assume the sign of `quantity` determines direction.

`transaction_id` is set for `sale` and `cancellation_return`, and is `null` for manual stock operations.

## Cancellation idempotency

`restoreForCancellation()` is **not idempotent**. It adds the supplied positive quantity after normal quantity validation, but it does not inspect existing `cancellation_return` movements or transaction status.

The cancellation caller must guarantee exactly-once restoration:

1. Lock or atomically transition the cancellation request / transaction.
2. Verify the transaction is being moved from `completed` to `cancelled` exactly once.
3. Restore each sold quantity once, using the original `transaction_items` quantities.
4. Skip restoration when the transaction is already cancelled or a restoration was already committed.
5. Keep the status update and stock restoration in the same outer database transaction.

A future database-level guard is recommended, but that schema change is owned by the database/model owner and is outside this foundation PR. A workable shape is a partial unique index on `(transaction_id, product_id)` for rows where `movement_type = 'cancellation_return'`. This assumes exactly one cancellation-return movement per product per transaction. If a transaction can contain duplicate product lines, the caller must aggregate those quantities and create one movement per product before relying on the index, or the guard must be adapted to the chosen data model.
