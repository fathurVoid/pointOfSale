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

## Activity Log API (Owner) — Phase 1

Semua endpoint activity log memerlukan autentikasi Sanctum (`auth:sanctum`), akun aktif, dan role `owner`.
- Guest tanpa autentikasi: `401 Unauthorized`.
- Akun `cashier` atau akun nonaktif: `403 Forbidden`.
- API bersifat **read-only**; tidak ada endpoint create, update, atau delete pada Phase 1.

### Riwayat Activity Log

- **Endpoint:** `GET /api/activity-logs`
- **Hak Akses:** `owner` aktif
- **Query Params (Opsional):**

| Parameter | Aturan |
|---|---|
| `actor_id` | Integer dan harus merujuk user yang ada. |
| `action` | Salah satu action Phase 1: `cashier.created`, `cashier.deactivated`, `cashier.reactivated`, `cashier.password_reset`, `owner.provisioned`, `auth.login`, `auth.logout`. |
| `target_type` | Untuk Phase 1 hanya `user`. Dapat digunakan tanpa `target_id`. |
| `target_id` | Integer minimal `1`; wajib disertai `target_type`. |
| `start_date` | Tanggal (`YYYY-MM-DD`); batas awal inklusif. |
| `end_date` | Tanggal (`YYYY-MM-DD`); batas akhir inklusif dan tidak boleh sebelum `start_date`. |
| `per_page` | Integer `1`–`100`; default `20`. |
| `page` | Halaman hasil; mengikuti konvensi pagination Laravel. |

- **Sorting:** `created_at DESC`, lalu `id DESC`. Tidak ada parameter sorting bebas.
- **Response `200 OK`:**

```json
{
  "data": [
    {
      "id": 10,
      "action": "cashier.created",
      "actor": {
        "id": 1,
        "name": "Owner Toko",
        "email": "owner@example.test"
      },
      "target": {
        "type": "user",
        "id": 2,
        "label": "Kasir Baru"
      },
      "metadata": {
        "email": "kasir.baru@example.test",
        "role": "cashier",
        "is_active": true
      },
      "created_at": "2026-12-15 10:00:00"
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1
  }
}
```

- **Catatan response:**
  - `actor` hanya memuat `id`, `name`, dan `email`. Actor `null` (misalnya `owner.provisioned` dari CLI) dikembalikan sebagai `null`.
  - `target` memuat `type`, `id`, dan `label`. Jika event tidak memiliki target, `target` bernilai `null`.
  - Label target memakai nama user jika masih tersedia. Jika tidak, response memakai fallback terkontrol `User #<id>`.
  - Metadata divalidasi terhadap schema allowlist eksplisit per action yang sama dengan validator saat logging. Hanya key dan nilai yang sesuai schema yang dikembalikan. Metadata legacy, malformed, tidak lengkap, memiliki key tambahan, atau berasal dari action yang tidak dikenal dikembalikan sebagai `null`; nilai mentah atau parsial tidak pernah diekspos.
  - Tidak ada field sensitif pada schema metadata. Password, hash, token, cookie, session ID, authorization header, CSRF token, raw request body, IP address, dan user agent tidak pernah disimpan atau dikembalikan. Denylist key sensitif (termasuk variasi snake_case/camelCase) berfungsi sebagai defense-in-depth, bukan pengganti allowlist per action.
  - Tidak ada endpoint untuk mengubah atau menghapus activity log.
- **Error `422`:** parameter tidak valid, misalnya action/target type tidak didukung, `target_id` tanpa `target_type`, rentang tanggal terbalik, atau `per_page` di luar `1`–`100`.

### Event Phase 1

| Action | Aktor | Target | Metadata schema (allowlist + constraint) |
|---|---|---|---|
| `cashier.created` | Owner atau `null` untuk pemanggilan service langsung | User kasir | `email` (string email valid, maks. 255), `role` (enum `cashier`, maks. 20), `is_active` (boolean) |
| `cashier.deactivated` | Owner atau `null` | User kasir | `is_active` (array dengan exact key `before` boolean dan `after` boolean), `sessions_revoked` (boolean) |
| `cashier.reactivated` | Owner atau `null` | User kasir | `is_active` (array dengan exact key `before` boolean dan `after` boolean) |
| `cashier.password_reset` | Owner atau `null` | User kasir | `sessions_revoked` (boolean) |
| `owner.provisioned` | `null` (CLI) | User Owner | `email` (string email valid, maks. 255), `role` (enum `owner`, maks. 20), `is_active` (boolean), `source` (enum `console`, maks. 20) |
| `auth.login` | User terautentikasi | User yang sama | `guard` (enum `web`, maks. 20) |
| `auth.logout` | User terautentikasi | User yang sama | Tidak ada key yang diizinkan; metadata `null` |

Semua key schema bersifat wajib dan tidak nullable. Key yang tidak dikenal, key milik action lain, tipe/enum/format/panjang yang tidak valid, atau nested array/object di luar `is_active.before`/`is_active.after` ditolak saat logging dan tidak pernah disimpan. Pada response API, metadata yang tidak lolos validasi schema dikembalikan sebagai `null`.

Login gagal dan request tidak terotorisasi tidak menghasilkan event. Pencatatan `auth.login`/`auth.logout` bersifat best-effort dan tidak mengubah response autentikasi jika logging gagal.

Kebijakan retensi, arsip, backup, dan penghapusan activity log belum final pada Phase 1.
