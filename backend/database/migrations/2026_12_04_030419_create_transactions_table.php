<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transactions', function (Blueprint $table) {
            $table->id();
            $table->string('transaction_number')->unique();
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete();
            $table->timestamp('transaction_date')->useCurrent();
            $table->decimal('total_amount', 15, 2);
            $table->decimal('amount_received', 15, 2);
            $table->decimal('change_amount', 15, 2);
            $table->string('payment_method', 30)->default('cash');
            $table->string('payment_status', 30)->default('paid');
            $table->string('transaction_status', 30)->default('completed');
            $table->timestamps();

            $table->index(['user_id', 'transaction_date']);
            $table->index('transaction_status');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (transaction_status IN ('completed', 'cancelled'))");
            DB::statement('ALTER TABLE transactions ADD CONSTRAINT transactions_amounts_check CHECK (total_amount >= 0 AND amount_received >= total_amount AND change_amount >= 0)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('transactions');
    }
};