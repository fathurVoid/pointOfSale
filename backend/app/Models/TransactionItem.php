<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransactionItem extends Model
{
    protected $fillable = [
        'transaction_id',
        'product_id',
        'product_name_snapshot',
        'cost_price_at_sale',
        'selling_price_at_sale',
        'quantity',
        'subtotal',
    ];

    protected function casts(): array
    {
        return [
            'cost_price_at_sale' => 'decimal:2',
            'selling_price_at_sale' => 'decimal:2',
            'quantity' => 'integer',
            'subtotal' => 'decimal:2',
        ];
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}