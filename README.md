# Point of Sale Management System

> **Status proyek:** Tahap 2 — Scaffolding lingkungan development lokal dan modul backend awal (belum di-commit/diverifikasi).
> Fondasi repositori Fase 1 selesai dan terintegrasi ke `develop` (PR #1 merged). Scaffolding lokal Laravel 13, React + Vite + Tailwind CSS, PostgreSQL 18, dan Docker Compose sudah ada. Autentikasi Sanctum, otorisasi Owner/Kasir, pengelolaan akun kasir, dan activity logging backend Phase 1 sudah diimplementasikan di branch kerja; modul bisnis POS lainnya dan deployment produksi **belum diimplementasikan**.

## 1. Judul Proyek

**Point of Sale Management System**
Sistem manajemen point of sale berbasis web yang dikembangkan secara kolaboratif oleh enam anggota tim.

## 2. Deskripsi Proyek

Point of Sale Management System adalah aplikasi web full-stack yang dirancang untuk membantu pemilik usaha dan kasir mengelola operasional penjualan secara terpusat. Aplikasi ini direncanakan mencakup pengelolaan produk, kategori, stok, transaksi penjualan, pembatalan transaksi, laporan penjualan, serta pengelolaan akun kasir.

Repositori ini menggunakan strategi **monorepo**, yaitu backend Laravel dan frontend React berada dalam satu repositori dengan batas tanggung jawab yang jelas untuk setiap anggota tim.

## 3. Tujuan Proyek

Tujuan utama proyek ini adalah:

1. Menyediakan sistem kasir yang terintegrasi untuk kebutuhan operasional toko.
2. Memisahkan tanggung jawab antara pemilik usaha dan kasir melalui autentikasi dan otorisasi berbasis peran.
3. Menyediakan pengelolaan produk, stok, transaksi, dan laporan yang konsisten.
4. Menerapkan praktik pengembangan kolaboratif menggunakan Git, Pull Request, dan pembagian modul yang jelas.
5. Menyediakan fondasi deployment yang dapat dioperasikan pada Linux VPS menggunakan Docker Compose dan Caddy.

## 4. Fitur Utama

Fitur backend berikut sudah tersedia di branch kerja, dengan verifikasi otomatis masih tertunda:

- Autentikasi login dan logout menggunakan Laravel Sanctum.
- Otorisasi berbasis peran untuk Owner dan Kasir.
- Pengelolaan akun kasir oleh Owner.
- Pencatatan aktivitas pengguna melalui activity log Phase 1 (Owner-only read API).

Fitur berikut **belum diimplementasikan** pada tahap ini:

- Pengelolaan kategori dan produk.
- Pengarsipan produk.
- Pengelolaan stok dan riwayat pergerakan stok.
- Katalog produk untuk kasir.
- Keranjang belanja dan proses checkout.
- Perhitungan pembayaran dan transaksi penjualan.
- Riwayat transaksi.
- Pengajuan dan persetujuan pembatalan transaksi.
- Pembuatan struk, termasuk PDF dan struk thermal.
- Laporan penjualan, laba kotor, dan statistik dashboard.
- Ekspor laporan ke PDF dan Excel.
- Deployment produksi menggunakan Docker Compose, Caddy, dan HTTPS.

## 5. Peran Pengguna

### Owner

Owner memiliki akses administratif yang lebih luas, termasuk:

- Melihat dan mengelola operasional toko.
- Mengelola akun kasir.
- Mengelola kategori dan produk.
- Melihat laporan penjualan dan laba.
- Menyetujui atau menolak pembatalan transaksi.

### Kasir

Kasir memiliki akses operasional terbatas, termasuk:

- Melakukan login dan logout.
- Melihat katalog produk.
- Membuat transaksi penjualan.
- Memproses pembayaran.
- Melihat riwayat transaksi sesuai hak akses.
- Mengajukan pembatalan transaksi jika diperlukan.

Pembatasan akses harus ditegakkan di backend, bukan hanya di antarmuka frontend.

## 6. Teknologi yang Digunakan

| Komponen | Keputusan |
|---|---|
| Backend | Laravel 13 |
| Runtime PHP | PHP 8.5 |
| Frontend | React |
| Frontend tooling | Vite |
| Styling | Tailwind CSS |
| Database | PostgreSQL 18 |
| Autentikasi | Laravel Sanctum SPA Cookie Authentication |
| Arsitektur API | REST API |
| Containerization | Docker |
| Orkestrasi | Docker Compose |
| Reverse proxy | Caddy |
| Version control | Git + GitHub |
| Strategi repositori | Monorepo |

Keputusan teknologi di atas telah disetujui oleh tim. Perubahan terhadap stack memerlukan persetujuan eksplisit.

## 7. Gambaran Struktur Direktori

```text
pointOfSale/
├── .dockerignore
├── .editorconfig
├── .gitattributes
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   └── feature_request.md
│   └── pull_request_template.md
├── .gitignore
├── .env.example                    # Template env Compose (root)
├── README.md
├── compose.yaml                    # Docker Compose lokal Phase 2
├── backend/                        # Scaffold Laravel 13 (API)
│   ├── .env.example
│   ├── app/ bootstrap/ config/ database/
│   ├── public/ resources/ routes/ storage/ tests/
│   ├── artisan
│   ├── composer.json
│   └── ...
├── frontend/                       # Scaffold React 19 + Vite 8 + Tailwind 4
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
├── docker/
│   ├── php/                        # Dockerfile/entrypoint/php.ini API lokal
│   │   ├── Dockerfile
│   │   ├── entrypoint.sh
│   │   └── php.ini
│   └── caddy/                      # Placeholder; Caddy produksi belum dikonfigurasi
│       └── .gitkeep
└── docs/
    ├── architecture.md
    ├── decisions.md
    └── local-development.md
```

Catatan:

- `backend/` berisi scaffold Laravel 13 untuk development lokal Docker; modul bisnis POS belum diimplementasikan.
- `frontend/` berisi scaffold React + Vite + Tailwind CSS; UI/fitur POS belum diimplementasikan.
- `compose.yaml` mendefinisikan service lokal `db`, `api`, dan `frontend`.
- `docker/caddy/` masih placeholder; reverse proxy/HTTPS produksi belum dikonfigurasi.
- File `.env` lokal dan `backend/.env` bersifat gitignored dan tidak boleh di-commit.

## 8. Ringkasan Tanggung Jawab Tim

| Anggota | Tanggung Jawab Utama |
|---|---|
| Person 1 | Fondasi repositori, Docker, skeleton React, autentikasi dan otorisasi, integrasi Sanctum, pengelolaan akun kasir, activity logging, deployment VPS, Caddy, HTTPS, dokumentasi deployment |
| Person 2 | Tujuh migrasi database utama, seeder utama, migrasi users, CRUD kategori, CRUD produk, pengarsipan produk |
| Person 3 | Pergerakan stok, pengelolaan stok, StockService, penyesuaian dan riwayat stok |
| Person 4 | Katalog produk untuk kasir, keranjang, checkout, perhitungan pembayaran, transaksi penjualan, riwayat transaksi |
| Person 5 | Pengajuan pembatalan transaksi, persetujuan pembatalan, pembuatan struk, PDF receipt, thermal receipt |
| Person 6 | Laporan penjualan, perhitungan laba kotor, statistik dashboard, ekspor PDF dan Excel |

### Batas kepemilikan database

- Person 2 memiliki tujuh migrasi database utama dan seeder utama, termasuk migrasi tabel `users`.
- Person 1 tidak boleh membuat, mengganti, atau memodifikasi migrasi utama milik Person 2.
- Tabel `activity_logs` dimiliki oleh Person 1 dan merupakan tabel terpisah. Migrasinya bersifat additive setelah migrasi Person 2, mereferensikan `users.id` melalui `actor_id` nullable dengan `restrictOnDelete()`, dan tidak mengubah migrasi utama.
- Migrasi `activity_logs` sudah dibuat di branch kerja `feature/cashier-account-management`, tetapi belum dijalankan/diverifikasi pada branch ini.

## 9. Status Pengembangan Saat Ini

### Sudah tersedia

- Repositori Git telah diinisialisasi dan remote GitHub dikonfigurasi.
- Struktur monorepo dasar dan dokumen fondasi Fase 1 tersedia.
- PR #1 (Phase 1 foundation) merged ke `develop`.
- Branch kerja activity logging: `feature/cashier-account-management` (pekerjaan Phase 1 activity logging belum di-commit/diverifikasi).
- Scaffold Laravel 13 di `backend/` (migrasi default Laravel ada, belum dimodifikasi/dijalankan; ownership Person 2 tetap berlaku).
- Scaffold React 19 + Vite 8 + Tailwind CSS 4 di `frontend/`.
- Docker Compose lokal (`compose.yaml`) untuk `db` (PostgreSQL 18), `api` (PHP 8.5 CLI), `frontend` (Node 24).
- Docker PHP lokal: `docker/php/Dockerfile`, `entrypoint.sh`, `php.ini`.
- Vite dev proxy lokal: `/api`, `/sanctum`, `/up` -> `http://api:8000`.
- Dokumentasi lokal: `docs/local-development.md`.
- Autentikasi Sanctum: login, logout, `me`, dan middleware user aktif.
- Otorisasi Owner/Kasir dan endpoint pengelolaan akun kasir.
- Activity logging backend Phase 1: tabel `activity_logs`, event kasir/Owner/auth, dan `GET /api/activity-logs` Owner-only.

### Belum tersedia / belum diimplementasikan

- Kontrak API POS dan endpoint bisnis.
- Migrasi/seeder bisnis utama milik Person 2 (termasuk `users`) — belum dibuat/dijalankan oleh Person 1.
- Modul POS: kategori, produk, stok, transaksi, pembatalan, struk, laporan, dashboard.
- Konfigurasi Caddy, HTTPS, deployment VPS produksi.
- Pengujian otomatis dan pipeline CI/CD.

## 10. Rencana Instruksi Setup

Instruksi setup lokal Docker Fase 2 tersedia di [`docs/local-development.md`](docs/local-development.md). Setup aplikasi bisnis POS lengkap masih belum tersedia.

### Prasyarat (local dev Docker)

- Git
- Docker Desktop (atau Docker Engine) dengan Docker Compose v2
- Akses ke repositori GitHub

Instalasi PHP/Composer/Node.js/PostgreSQL di host **tidak wajib** untuk workflow Docker lokal normal.

### Langkah setup lokal (Phase 2 scaffolding)

1. Clone repositori dan checkout branch yang sesuai.
2. Siapkan file environment Compose: salin `.env.example` menjadi `.env`.
3. Jalankan `docker compose up -d --build`.
4. Cek status dengan `docker compose ps`.
5. Akses frontend: `http://localhost:5173`.
6. Cek API health: `http://localhost:8000/up` (atau gunakan `APP_PORT` jika port 8000 konflik di Windows).

### Belum tersedia / tidak boleh dijalankan

- Migrasi/seeder bisnis POS (ownership Person 2) — **jangan dijalankan** selama Phase 2 tanpa koordinasi/persetujuan eksplisit.
- Endpoint bisnis POS, transaksi, pembatalan, struk, dan laporan — belum diimplementasikan.
- Verifikasi test dan migrasi activity logging memerlukan otorisasi eksplisit; migrasi `activity_logs` belum dijalankan pada branch ini.
- Konfigurasi Caddy/HTTPS/deployment VPS — belum dikonfigurasi.

## 11. Alur Kerja Git

Branch strategy yang disetujui:

- `main` — kode stabil yang siap produksi.
- `develop` — branch integrasi.
- `feature/*` — pengembangan fitur.
- `fix/*` — perbaikan bug.

Semua integrasi dilakukan melalui Pull Request. Person 3 meninjau pekerjaan Person 1 dan Person 2.

Ketentuan:

- Jangan bekerja langsung di `main`.
- Jangan menghapus atau force-push branch.
- Jangan mengubah pengaturan branch protection tanpa persetujuan.
- Setiap operasi Git yang mengubah state memerlukan persetujuan eksplisit.

## 12. Dokumentasi Terkait

- [`docs/architecture.md`](docs/architecture.md) — arsitektur sistem dan batas keamanan.
- [`docs/decisions.md`](docs/decisions.md) — keputusan teknis yang telah disetujui dan daftar keputusan yang belum diselesaikan.

## Reporting (Person 6)

Owner: Dashboard and Laporan (date, product and cashier filters, PDF/XLSX downloads). Cashier: own dashboard only. Sales use historical transaction item prices; cancelled transactions are excluded. Gross profit excludes operating expenses. See [report testing](docs/testing.md).
