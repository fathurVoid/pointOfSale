## Sales Transactions & POS API (Person 4)

Semua endpoint di bawah ini wajib menyertakan autentikasi Sanctum (`auth:sanctum`) dan akun berstatus aktif.

### 1. Daftar Produk Tersedia untuk Kasir
- **Endpoint:** `GET /api/pos/products`
- **Query Params (Opsional):** `search` (pencarian berdasarkan nama produk atau SKU)
- **Response `200 OK`:**
```json
{
  "products": [
    {
      "id": 1,
      "category_name": "Minuman",
      "name": "Kopi Susu Gula Aren",
      "sku": "MIN-001",
      "selling_price": 18000,
      "stock_quantity": 25,
      "unit": "cup",
      "is_active": true
    }
  ]
}