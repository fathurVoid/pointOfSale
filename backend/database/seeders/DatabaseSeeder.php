<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $minuman = Category::firstOrCreate(['name' => 'Minuman'], ['description' => 'Aneka minuman kopi dan teh']);
        $makanan = Category::firstOrCreate(['name' => 'Makanan'], ['description' => 'Makanan berat dan roti']);
        $snack = Category::firstOrCreate(['name' => 'Snack'], ['description' => 'Camilan ringan']);

        $products = [
            [
                'category_id' => $minuman->id,
                'name' => 'Kopi Susu Gula Aren',
                'sku' => 'MIN-001',
                'cost_price' => 10000,
                'selling_price' => 18000,
                'stock_quantity' => 25,
                'unit' => 'cup',
                'minimum_stock' => 5,
                'is_active' => true,
            ],
            [
                'category_id' => $minuman->id,
                'name' => 'Es Teh Manis Jumbo',
                'sku' => 'MIN-002',
                'cost_price' => 3500,
                'selling_price' => 8000,
                'stock_quantity' => 40,
                'unit' => 'cup',
                'minimum_stock' => 10,
                'is_active' => true,
            ],
            [
                'category_id' => $makanan->id,
                'name' => 'Nasi Goreng Spesial',
                'sku' => 'MAK-001',
                'cost_price' => 15000,
                'selling_price' => 25000,
                'stock_quantity' => 12,
                'unit' => 'porsi',
                'minimum_stock' => 3,
                'is_active' => true,
            ],
            [
                'category_id' => $makanan->id,
                'name' => 'Roti Bakar Cokelat Keju',
                'sku' => 'MAK-002',
                'cost_price' => 8000,
                'selling_price' => 15000,
                'stock_quantity' => 3,
                'unit' => 'porsi',
                'minimum_stock' => 5,
                'is_active' => true,
            ],
            [
                'category_id' => $snack->id,
                'name' => 'Kentang Goreng Original',
                'sku' => 'SNK-001',
                'cost_price' => 7000,
                'selling_price' => 14000,
                'stock_quantity' => 0,
                'unit' => 'porsi',
                'minimum_stock' => 5,
                'is_active' => true,
            ],
            [
                'category_id' => $snack->id,
                'name' => 'Pisang Cokelat Lumer',
                'sku' => 'SNK-002',
                'cost_price' => 6500,
                'selling_price' => 12000,
                'stock_quantity' => 18,
                'unit' => 'porsi',
                'minimum_stock' => 5,
                'is_active' => true,
            ],
        ];

        foreach ($products as $item) {
            Product::firstOrCreate(['sku' => $item['sku']], $item);
        }
    }
}