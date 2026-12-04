<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transaction_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('transaction_id')
                ->constrained('transactions')
                ->cascadeOnDelete();
            $table->foreignId('product_id')
                ->constrained('products')
                ->restrictOnDelete();
            $table->integer('quantity');
            $table->decimal('cost_price', 15, 2);
            $table->decimal('selling_price', 15, 2);
            $table->decimal('subtotal', 15, 2);
            $table->timestamps();

            $table->index('transaction_id');
            $table->index('product_id');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE transaction_items ADD CONSTRAINT transaction_items_quantity_check CHECK (quantity > 0)');
            DB::statement('ALTER TABLE transaction_items ADD CONSTRAINT transaction_items_price_check CHECK (cost_price >= 0 AND selling_price >= 0 AND subtotal >= 0)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('transaction_items');
    }
};