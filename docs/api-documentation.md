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

## Pengelolaan Akun Kasir (Owner)

Semua endpoint di bawah ini memerlukan autentikasi Sanctum (`auth:sanctum`), akun aktif, dan role `owner`.
- Guest tanpa autentikasi: `401 Unauthorized`.
- Akun `cashier` atau akun nonaktif: `403 Forbidden`.
- Target endpoint harus akun `cashier`. Target akun `owner` atau non-kasir lain: `422 Unprocessable Entity`.
- ID user yang tidak ada: `404 Not Found`.
- Password hash, password plaintext, dan `remember_token` tidak pernah dikembalikan di response.

### 1. Daftar Akun Kasir
- **Endpoint:** `GET /api/cashiers`
- **Hak Akses:** `owner`
- **Catatan:** Mengembalikan seluruh akun `cashier`, baik aktif maupun nonaktif, terurut berdasarkan `name` lalu `id`. Akun `owner` tidak pernah disertakan.
- **Response `200 OK`:**
```json
{
  "data": [
    {
      "id": 2,
      "name": "Kasir Baru",
      "email": "kasir.baru@example.test",
      "role": "cashier",
      "is_active": true,
      "created_at": "2026-12-15 10:00:00",
      "updated_at": "2026-12-15 10:00:00"
    }
  ]
}
```

### 2. Buat Akun Kasir
- **Endpoint:** `POST /api/cashiers`
- **Hak Akses:** `owner`
- **Request Body:**
```json
{
  "name": "Kasir Baru",
  "email": "kasir.baru@example.test",
  "password": "MinimalDuaBelas",
  "password_confirmation": "MinimalDuaBelas"
}
```
- **Aturan validasi:**
  - `name`: wajib, string, maksimal 100 karakter.
  - `email`: wajib, format email valid, maksimal 255 karakter, unik setelah trim/lowercase.
  - `password`: wajib, string, minimal 12 karakter, wajib cocok dengan `password_confirmation`.
  - Input `role` dan `is_active` diabaikan; server selalu menetapkan `role = cashier` dan `is_active = true`.
- **Response `201 Created`:**
```json
{
  "message": "Akun kasir berhasil dibuat.",
  "data": {
    "id": 2,
    "name": "Kasir Baru",
    "email": "kasir.baru@example.test",
    "role": "cashier",
    "is_active": true,
    "created_at": "2026-12-15 10:00:00",
    "updated_at": "2026-12-15 10:00:00"
  }
}
```
- **Error `422`:** error validasi field; jika email sudah dipakai (termasuk akibat request bersamaan), error dilaporkan pada field `email`.

### 3. Nonaktifkan Akun Kasir
- **Endpoint:** `PATCH /api/cashiers/{cashier}/deactivate`
- **Hak Akses:** `owner`
- **Catatan:**
  - Mengubah `is_active` menjadi `false` dan menghapus seluruh sesi database milik kasir target dalam transaksi yang sama bila sesi database menggunakan koneksi yang sama dengan aplikasi.
  - Sesi user lain tidak dihapus.
  - Jika `SESSION_DRIVER=database` dan `SESSION_CONNECTION` berbeda dari koneksi model `User`, operasi ditolak (`500` akibat `LogicException`) sebelum akun diubah; atomicity lintas koneksi tidak diklaim.
- **Response `200 OK`:**
```json
{
  "message": "Akun kasir berhasil dinonaktifkan.",
  "data": {
    "id": 2,
    "name": "Kasir Baru",
    "email": "kasir.baru@example.test",
    "role": "cashier",
    "is_active": false,
    "created_at": "2026-12-15 10:00:00",
    "updated_at": "2026-12-15 10:05:00"
  }
}
```
- **Error `422`:** target bukan kasir (`Hanya akun kasir yang dapat dikelola melalui endpoint ini.`) atau kasir sudah nonaktif (`Akun kasir sudah nonaktif.`).

### 4. Aktifkan Kembali Akun Kasir
- **Endpoint:** `PATCH /api/cashiers/{cashier}/reactivate`
- **Hak Akses:** `owner`
- **Response `200 OK`:**
```json
{
  "message": "Akun kasir berhasil diaktifkan.",
  "data": {
    "id": 2,
    "name": "Kasir Baru",
    "email": "kasir.baru@example.test",
    "role": "cashier",
    "is_active": true,
    "created_at": "2026-12-15 10:00:00",
    "updated_at": "2026-12-15 10:10:00"
  }
}
```
- **Error `422`:** target bukan kasir (`Hanya akun kasir yang dapat dikelola melalui endpoint ini.`) atau kasir sudah aktif (`Akun kasir sudah aktif.`).

### 5. Reset Password Akun Kasir
- **Endpoint:** `PUT /api/cashiers/{cashier}/password`
- **Hak Akses:** `owner`
- **Request Body:**
```json
{
  "password": "PasswordBaru123",
  "password_confirmation": "PasswordBaru123"
}
```
- **Aturan validasi:** `password` wajib, string, minimal 12 karakter, dan cocok dengan `password_confirmation`.
- **Catatan:**
  - Diperbolehkan untuk kasir aktif maupun nonaktif.
  - Menghapus seluruh sesi database milik kasir target dalam transaksi yang sama dengan perubahan password bila sesi database menggunakan koneksi yang sama dengan aplikasi.
  - Jika `SESSION_DRIVER=database` dan `SESSION_CONNECTION` berbeda dari koneksi model `User`, operasi ditolak (`500` akibat `LogicException`) sebelum password diubah; atomicity lintas koneksi tidak diklaim.
- **Response `200 OK`:**
```json
{
  "message": "Password kasir berhasil direset."
}
```
- **Error `422`:** target bukan kasir (`Hanya akun kasir yang dapat dikelola melalui endpoint ini.`) atau validasi password gagal.

### Format Error Validasi
Error validasi mengikuti format standar Laravel:
```json
{
  "message": "The given data was invalid.",
  "errors": {
    "password": [
      "The password field must be at least 12 characters."
    ]
  }
}
```
Pesan aktual dapat berbeda sesuai locale default aplikasi.
