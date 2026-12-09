<?php

namespace App\Services;

use DomainException;

class StockCalculator
{
    public const TYPES = ['stock_in', 'stock_out', 'stock_adjustment', 'sale', 'cancellation_return'];

    public static function delta(string $type, int $current, int $qty): int
    {
        if (! in_array($type, self::TYPES, true)) {
            throw new DomainException("Tipe pergerakan stok tidak valid: {$type}");
        }

        if ($type === 'stock_adjustment') {
            if ($qty < 0) {
                throw new DomainException('Stok hasil penyesuaian tidak boleh negatif.');
            }
            if ($qty === $current) {
                throw new DomainException('Stok hasil penyesuaian sama dengan stok saat ini.');
            }
            return $qty - $current;
        }

        if ($qty <= 0) {
            throw new DomainException('Jumlah harus lebih dari 0.');
        }

        $delta = in_array($type, ['stock_in', 'cancellation_return'], true) ? $qty : -$qty;

        if ($current + $delta < 0) {
            throw new DomainException('Stok tidak mencukupi.');
        }

        return $delta;
    }
}