# Arsitektur Sistem — Point of Sale Management System

> **Status:** Dokumen arsitektur hidup. Fase 1 fondasi selesai; Fase 2 scaffolding lingkungan development lokal sudah diimplementasikan di branch kerja (`feature/docker-local-environment`, belum di-commit/PR). Autentikasi Sanctum, otorisasi Owner/Kasir, pengelolaan akun kasir, dan activity logging backend Phase 1 sudah ada di branch kerja (belum diverifikasi/di-commit). Modul bisnis POS lainnya dan komponen produksi masih planned/belum diimplementasikan.

## 1. Ringkasan Sistem

Point of Sale Management System direncanakan sebagai aplikasi web full-stack dengan pemisahan tanggung jawab antara frontend, backend, database, dan lapisan deployment.

| Lapisan | Teknologi | Peran |
|---|---|---|
| Frontend | React + Vite | Antarmuka pengguna responsif untuk Owner dan Kasir |
| Styling | Tailwind CSS | Sistem desain dan styling antarmuka |
| Backend | Laravel 13 | REST API, validasi, logika bisnis, otorisasi |
| Runtime backend | PHP 8.5 | Menjalankan aplikasi Laravel |
| Database | PostgreSQL 18 | Penyimpanan data relasional |
| Autentikasi | Laravel Sanctum SPA Cookie | Autentikasi berbasis session cookie untuk SPA |
| Orkestrasi lokal | Docker Compose | Menjalankan layanan pengembangan secara terisolasi |
| Reverse proxy produksi | Caddy | HTTPS/TLS, routing, dan penyajian aset produksi |
| Deployment | Linux VPS | Lingkungan produksi |

Prinsip utama:

- Frontend React **tidak mengakses database secara langsung**.
- Seluruh akses data dilakukan melalui REST API Laravel.
- Otorisasi dan validasi utama berada di backend.
- Frontend hanya menampilkan atau menyembunyikan elemen berdasarkan hak akses, tetapi bukan sebagai satu-satunya pengaman.
- Konfigurasi sensitif disimpan melalui environment variable, bukan di dalam source code.

## 1A. Status Implementasi (Fase 2)

**Implemented locally (Phase 2 scaffolding):**
- Laravel 13 scaffold di `backend/` (PHP 8.5 CLI di container API).
- React 19 + Vite 8 + Tailwind CSS 4 scaffold di `frontend/`.
- PostgreSQL 18 Alpine sebagai service Docker internal (`db`).
- Docker Compose lokal (`compose.yaml`) dengan service `db`, `api`, `frontend`.
- Internal Docker networking (`pos_network`) dan service discovery (`db`, `api`).
- Vite dev proxy lokal `/api`, `/sanctum`, `/up` -> `http://api:8000`.
- Persistent named volumes: `db_data`, `backend_vendor`, `frontend_node_modules`.
- Healthchecks: DB `pg_isready`, API `GET /up`, Frontend `GET /`.
- Autentikasi Sanctum SPA: login, logout, `me`, dan middleware user aktif.
- Otorisasi Owner/Kasir dan pengelolaan akun kasir Owner-only.
- Activity logging backend Phase 1: tabel `activity_logs`, logger transaksional, event kasir/Owner/auth, dan API riwayat Owner-only.

**Still planned / not yet implemented:**
- POS business modules/API contracts (products, stock, transactions, cancellation, receipts, reports).
- Production Caddy reverse proxy, HTTPS/TLS, and production static serving.
- VPS deployment pipeline and production hardening.
- Person 2-owned main migrations/seeders execution/integration.

## 2. Alur Permintaan yang Direncanakan

Alur konseptual permintaan pengguna:

1. Pengguna membuka aplikasi React melalui browser.
2. React mengirim HTTP request ke Laravel REST API.
3. Laravel memvalidasi autentikasi menggunakan Sanctum.
4. Laravel memeriksa otorisasi berdasarkan peran dan aturan bisnis.
5. Laravel memproses logika bisnis yang relevan.
6. Laravel mengakses PostgreSQL melalui Eloquent/query yang tervalidasi.
7. Laravel mengembalikan response JSON ke React.
8. React memperbarui tampilan berdasarkan response tersebut.

```text
Browser
  │
  ▼
React SPA
  │  HTTP/JSON + session cookie + CSRF token
  ▼
Laravel REST API
  │  autentikasi, otorisasi, validasi, logika bisnis
  ▼
PostgreSQL
```

### Prinsip alur

- Request yang mengubah data harus melalui validasi dan otorisasi backend.
- Error bisnis dikembalikan dalam format response yang konsisten.
- Frontend tidak boleh mengandalkan status UI sebagai pengganti pemeriksaan backend.
- Aktivitas sensitif dicatat ke tabel `activity_logs` melalui service logging eksplisit; implementasi backend Phase 1 tersedia di branch kerja.

## 3. Arsitektur Pengembangan Lokal

Lingkungan development lokal Phase 2 diimplementasikan dengan Docker Compose (`compose.yaml`).

| Komponen | Implementasi Lokal | Port / Akses | Catatan |
|---|---|---|---|
| PostgreSQL 18 | `postgres:18-alpine` (`pos_db`) | Internal `5432`, **tidak dipublish ke host** | Data persisten di volume `db_data` |
| Laravel API | PHP 8.5 CLI container (`pos_api`) menjalankan `php artisan serve --host=0.0.0.0 --port=8000` | Host `${APP_PORT:-8000}` -> container `8000` | Healthcheck `GET /up`; `/api/health` sementara dev-only |
| React Frontend | Node 24 container (`pos_frontend`) menjalankan Vite dev server | Host `${FRONTEND_PORT:-5173}` -> container `5173` | Proxy `/api`, `/sanctum`, `/up` ke `http://api:8000` |
| Docker network | `pos_network` (bridge) | Internal DNS: `db`, `api`, `frontend` | DB hanya diakses dari network internal |
| Caddy | Belum diimplementasikan | - | Direncanakan untuk produksi |

### Catatan pengembangan lokal

- Root `.env` (gitignored) menyediakan variabel Compose seperti `APP_PORT`, `FRONTEND_PORT`, `POSTGRES_*`.
- `backend/.env` (gitignored) dibuat dari `backend/.env.example` oleh entrypoint jika belum ada; untuk Docker dev gunakan driver pgsql/file/sync sesuai compose.
- Windows dapat memerlukan `APP_PORT=18080` jika port 8000 termasuk excluded port range (workaround lokal terverifikasi).
- Tidak ada migrasi/seeder yang dijalankan otomatis saat startup.
- Konfigurasi Caddy produksi, HTTPS, dan deployment VPS belum diimplementasikan.

## 4. Arsitektur Produksi

Produksi direncanakan berjalan pada Linux VPS dengan Docker Compose.

```text
Internet
  │
  ▼
Caddy (HTTPS/TLS, reverse proxy)
  │
  ├── Aset statis React production build
  │
  └── Laravel REST API / PHP-FPM
          │
          ▼
      PostgreSQL
```

### Komponen produksi

- **Linux VPS** sebagai host.
- **Docker Compose** sebagai orkestrasi layanan.
- **Caddy** sebagai reverse proxy dan pengelola HTTPS otomatis.
- **Laravel backend** sebagai REST API.
- **React production build** yang disajikan sebagai aset statis.
- **PostgreSQL** dengan persistent volume.
- **Jaringan internal Docker** untuk komunikasi antar-service.
- **Restart policy** untuk layanan utama.
- **Backup dan pemulihan database** sebagai rencana operasional.

### Prinsip produksi

- Hanya port `80` dan `443` yang diekspos ke publik untuk trafik web.
- PostgreSQL tidak diekspos langsung ke internet.
- Sertifikat TLS dan konfigurasi Caddy disimpan pada volume persisten.
- Data PostgreSQL disimpan pada volume persisten.
- File `storage/` Laravel dan log operasional perlu strategi persistensi.
- Kredensial produksi hanya tersedia melalui environment variable atau mekanisme secret yang disetujui.
- Deployment, konfigurasi domain, dan pengaturan VPS belum dilakukan pada Tahap 1.

## 5. Batas Keamanan

### Autentikasi

- Autentikasi direncanakan menggunakan **Laravel Sanctum SPA Cookie Authentication**.
- SPA React dan API direncanakan berada dalam konteks origin yang mendukung cookie authentication.
- Session cookie harus menggunakan konfigurasi `HttpOnly`, `Secure` pada produksi, dan kebijakan `SameSite` yang sesuai.
- Endpoint login dan logout dicatat secara best-effort ke activity log dan tidak boleh gagal hanya karena pencatatan log gagal.
- Password disimpan sebagai hash, bukan plaintext.

### Otorisasi

- Otorisasi utama dilakukan di backend Laravel.
- Role-Based Access Control menggunakan nilai peran `owner` dan `cashier`.
- Middleware atau Gate backend harus memeriksa peran pada setiap endpoint yang sensitif.
- Frontend hanya membantu pengalaman pengguna; frontend tidak boleh menjadi satu-satunya kontrol akses.
- Endpoint pengelolaan kasir hanya boleh diakses oleh Owner.
- Endpoint transaksi dan katalog memiliki aturan akses yang sesuai untuk Kasir dan Owner.

### CSRF dan CORS

- Perlindungan CSRF harus diaktifkan untuk autentikasi berbasis cookie.
- Konfigurasi CORS harus membatasi origin yang diizinkan.
- Konfigurasi domain, cookie, dan CORS harus konsisten antara pengembangan dan produksi.
- Detail implementasi belum ditentukan pada Tahap 1.

### Rahasia dan konfigurasi

- File `.env` asli tidak boleh dikomit.
- Hanya file `.env.example` yang boleh tersedia di repositori.
- Kredensial database, kunci aplikasi, dan rahasia deployment tidak boleh ditulis di dokumentasi publik atau source code.
- Hak akses file dan environment produksi harus dibatasi.

### Isolasi database

- PostgreSQL produksi tidak boleh diekspos ke internet.
- Akses database hanya melalui jaringan internal Docker.
- Akun database aplikasi menggunakan hak akses minimum yang diperlukan.
- Backup database harus disimpan dan diakses secara aman.

### Activity Logging (Phase 1)

- Implementasi backend Phase 1 berada di branch kerja `feature/cashier-account-management` (belum diverifikasi/di-commit).
- Tabel kustom `activity_logs` menyimpan actor nullable (FK `users.id` dengan `restrictOnDelete()`), action, target polimorfik level aplikasi tanpa FK, metadata JSON, dan `created_at` immutable; tidak memiliki `updated_at`.
- Event Phase 1: `cashier.created`, `cashier.deactivated`, `cashier.reactivated`, `cashier.password_reset`, `owner.provisioned`, `auth.login`, dan `auth.logout`.
- Mutasi akun kasir dan provisioning Owner menulis activity record dalam transaksi yang sama; kegagalan logging me-rollback mutasi.
- `auth.login` dan `auth.logout` bersifat best-effort dan tidak memutus autentikasi jika logging gagal.
- API `GET /api/activity-logs` hanya untuk Owner aktif, bersifat read-only dan paginated, dengan filter yang tervalidasi.
- Metadata divalidasi terhadap schema allowlist eksplisit per action oleh validator bersama (`App\Support\ActivityMetadata`) untuk logging maupun serialisasi API; key tidak dikenal, tipe/enum/format/panjang tidak valid, dan nested array/object di luar schema ditolak. API hanya mengembalikan metadata tervalidasi dan `null` untuk metadata invalid/legacy.
- Denylist key sensitif (termasuk variasi snake_case/camelCase) dipertahankan sebagai defense-in-depth, bukan mekanisme utama. Tidak ada field sensitif pada schema; tidak menyimpan IP address, user agent, password, hash, token, cookie, session ID, authorization header, CSRF token, atau raw request body.
- Tidak memakai Eloquent observer atau seeder; migrasi bersifat additive dan tidak mengubah skema Person 2.
- Retensi, arsip, backup, dan strategi penghapusan user/log belum final.

## 6. Batas Integrasi Tim

| Anggota | Modul utama | Batas integrasi |
|---|---|---|
| Person 1 | Fondasi repositori, Docker, React skeleton, autentikasi, otorisasi, akun kasir, activity log, deployment | Menyediakan fondasi dan kontrak autentikasi; tidak memodifikasi migrasi utama Person 2 |
| Person 2 | Tujuh migrasi utama, seeder utama, `users`, kategori, produk, arsip produk | Pemilik skema database utama dan kontrak `users` |
| Person 3 | Stok, StockService, penyesuaian dan riwayat stok | Bergantung pada skema produk dan transaksi yang disepakati |
| Person 4 | Katalog kasir, keranjang, checkout, pembayaran, transaksi, riwayat transaksi | Bergantung pada produk, stok, autentikasi, dan kontrak API |
| Person 5 | Pembatalan transaksi, persetujuan, struk PDF dan thermal | Bergantung pada transaksi, otorisasi, dan data penjualan |
| Person 6 | Laporan penjualan, laba kotor, dashboard, ekspor PDF/Excel | Bergantung pada data transaksi, produk, dan stok |

### Kontrak integrasi utama

1. **Users table** dimiliki oleh Person 2 dan harus mendukung:
   - identitas pengguna;
   - nama;
   - email unik;
   - password hash;
   - peran `owner` atau `cashier`;
   - status aktivasi;
   - timestamp.
2. **Activity log** dimiliki oleh Person 1 dan mereferensikan `users.id` melalui `actor_id` nullable dengan `restrictOnDelete()`; target dicatat sebagai referensi polimorfik level aplikasi.
3. **API contract** untuk autentikasi, pengguna, produk, stok, transaksi, dan laporan harus disepakati sebelum implementasi saling bergantung.
4. **Migrasi aktivitas** dibuat sebagai migrasi additive setelah migrasi Person 2; perubahan skema lanjutan harus dikoordinasikan dengan Person 2.

## 7. Keputusan yang Belum Diselesaikan

Detail berikut sengaja belum ditetapkan pada Tahap 1:

- Nama domain produksi dan penyedia VPS.
- Versi image Docker yang akan dipin.
- Port host dan nama service Docker.
- Konfigurasi Caddy untuk pengembangan lokal.
- Detail kontrak API dan format response.
- Strategi migrasi dan seeding awal untuk akun Owner.
- Kepemilikan dan kebutuhan migrasi `personal_access_tokens` Sanctum.
- Kebijakan retensi dan backup activity log.
- Pipeline CI/CD dan strategi pengujian otomatis.
- Konfigurasi branch protection GitHub.

Keputusan tersebut harus dicatat secara eksplisit sebelum implementasi terkait dimulai.
