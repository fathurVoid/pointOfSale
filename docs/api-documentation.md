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
```

### 2. Proses Checkout & Pembayaran Tunai
- **Endpoint:** `POST /api/transactions`
- **Request Body:**
```json
{
  "items": [
    { "product_id": 1, "quantity": 2 }
  ],
  "amount_received": 50000
}
```
- **Catatan Sistem:**
  - Total harga, kembalian, dan subtotal dihitung di backend menggunakan integer minor units (*sen*) dari `selling_price` terbaru di database dan disimpan sebagai *snapshot* (`selling_price` dan `cost_price`) pada `transaction_items`.
  - Menggunakan `DB::transaction()` dan *pessimistic row locking* (`lockForUpdate()`) untuk mencegah *overselling* dan menjamin nomor transaksi (`TRX-YYYYMMDD-XXXX`) tetap unik secara konkuren.
  - Otomatis mengurangi stok produk dan mencatat audit trail `sale` di `stock_movements`.
- **Response `201 Created`:**
```json
{
  "message": "Transaksi berhasil diproses.",
  "transaction": {
    "id": 1,
    "transaction_number": "TRX-20261205-0001",
    "user_id": 1,
    "cashier_name": "Admin",
    "transaction_date": "2026-12-05 10:52:00",
    "total_amount": 36000,
    "amount_received": 50000,
    "change_amount": 14000,
    "payment_method": "cash",
    "payment_status": "paid",
    "transaction_status": "completed",
    "items": [
      {
        "id": 1,
        "product_id": 1,
        "product_name": "Kopi Susu Gula Aren",
        "sku": "MIN-001",
        "quantity": 2,
        "cost_price": 10000,
        "selling_price": 18000,
        "subtotal": 36000
      }
    ]
  }
}
```

### 3. Riwayat Transaksi (Paginated)
- **Endpoint:** `GET /api/transactions`
- **Query Params (Opsional):** `page` (default `1`), `per_page` (default `10`, maks `50`), `search` (nomor transaksi), `date` (`YYYY-MM-DD`)
- **Hak Akses:** `owner` melihat seluruh transaksi toko; `cashier` hanya melihat transaksi miliknya sendiri.
- **Response `200 OK`:**
```json
{
  "transactions": [],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 10,
    "total": 0
  }
}
```

### 4. Detail Transaksi
- **Endpoint:** `GET /api/transactions/{id}`
- **Hak Akses:** `owner` dapat mengakses semua detail transaksi; `cashier` hanya dapat mengakses miliknya sendiri (`403 Forbidden` jika mengakses milik kasir lain).