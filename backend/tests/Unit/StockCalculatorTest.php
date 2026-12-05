<?php

namespace Tests\Unit;

use App\Services\StockCalculator;
use DomainException;
use PHPUnit\Framework\TestCase;

class StockCalculatorTest extends TestCase
{
    public function test_stock_in_adds(): void
    {
        $this->assertSame(5, StockCalculator::delta('stock_in', 10, 5));
    }

    public function test_sale_subtracts(): void
    {
        $this->assertSame(-3, StockCalculator::delta('sale', 10, 3));
    }

    public function test_cancellation_return_adds(): void
    {
        $this->assertSame(2, StockCalculator::delta('cancellation_return', 10, 2));
    }

    public function test_adjustment_returns_difference(): void
    {
        $this->assertSame(-4, StockCalculator::delta('stock_adjustment', 10, 6));
    }

    public function test_out_beyond_stock_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        StockCalculator::delta('stock_out', 2, 5);
    }

    public function test_zero_quantity_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        StockCalculator::delta('stock_in', 10, 0);
    }

    public function test_negative_adjustment_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        StockCalculator::delta('stock_adjustment', 10, -1);
    }

    public function test_invalid_type_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        StockCalculator::delta('hack', 10, 1);
    }

    public function test_adjustment_with_same_stock_is_rejected(): void
    {
        $this->expectException(DomainException::class);
        StockCalculator::delta('stock_adjustment', 10, 10);
    }
}