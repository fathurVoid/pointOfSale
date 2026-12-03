# Point of Sale Management System

> **Status proyek:** Tahap 1 — Fondasi repositori dan dokumentasi.
> Aplikasi Laravel, React, Docker, autentikasi, transaksi, dan laporan **belum diimplementasikan** dan belum dapat dijalankan.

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

## 4. Fitur Utama yang Direncanakan

Fitur berikut **belum diimplementasikan** pada tahap ini:

- Autentikasi login dan logout menggunakan Laravel Sanctum.
- Otorisasi berbasis peran untuk Owner dan Kasir.
- Pengelolaan akun kasir oleh Owner.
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
- Pencatatan aktivitas pengguna melalui activity log.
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
├── backend/                 # Direncanakan: aplikasi Laravel API
│   └── .gitkeep
├── frontend/                # Direncanakan: aplikasi React + Vite
│   └── .gitkeep
├── docker/
│   ├── php/                 # Direncanakan: konfigurasi image PHP
│   │   └── .gitkeep
│   └── caddy/               # Direncanakan: konfigurasi Caddy
│       └── .gitkeep
├── docs/
│   ├── architecture.md      # Dokumentasi arsitektur sistem
│   └── decisions.md         # Dokumentasi keputusan teknis
├── .gitignore
└── README.md
```

Catatan:

- Folder `backend/`, `frontend/`, dan `docker/` saat ini hanya berisi placeholder.
- File `docker-compose.yml` dan `docker-compose.prod.yml` **belum dibuat** pada tahap ini.
- Aplikasi Laravel dan React **belum di-scaffold**.
- Migrasi dan seeder database **belum dibuat**.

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
- Tabel `activity_logs` dimiliki oleh Person 1 dan merupakan tabel terpisah. Migrasinya harus dikoordinasikan dengan Person 2 karena mereferensikan `users.id`.
- Migrasi `activity_logs` belum dibuat pada tahap ini.

## 9. Status Pengembangan Saat Ini

### Sudah tersedia

- Repositori Git telah diinisialisasi.
- Remote GitHub telah dikonfigurasi.
- Branch `main` tersedia.
- Branch `develop` dan `feature/project-foundation` disiapkan untuk alur kerja pengembangan.
- Struktur direktori monorepo dasar telah dibuat.
- File `.gitignore` tingkat root telah disiapkan.
- Dokumentasi arsitektur dan keputusan teknis telah disiapkan.

### Belum tersedia

- Aplikasi Laravel 13.
- Aplikasi React + Vite.
- Konfigurasi Tailwind CSS.
- Konfigurasi Docker dan Docker Compose.
- Container PostgreSQL.
- Migrasi dan seeder database.
- Autentikasi dan logout.
- Middleware otorisasi peran.
- Pengelolaan akun kasir.
- Implementasi activity logging.
- Fitur stok, transaksi, pembatalan, struk, dan laporan.
- Konfigurasi Caddy.
- Deployment VPS dan HTTPS.
- Pengujian otomatis dan pipeline CI/CD.

## 10. Rencana Instruksi Setup

Bagian ini masih berupa rencana. Instruksi setup yang dapat dijalankan akan ditambahkan setelah aplikasi dan konfigurasi Docker tersedia.

### Prasyarat yang direncanakan

- Git
- PHP 8.5 dan Composer
- Node.js dan npm
- Docker Desktop atau Docker Engine dengan Docker Compose
- PostgreSQL 18, baik melalui Docker maupun instalasi lokal
- Akses ke repositori GitHub

### Langkah setup yang direncanakan

1. Clone repositori.
2. Siapkan file environment berdasarkan `.env.example`.
3. Jalankan container PostgreSQL, Laravel, React, dan Caddy melalui Docker Compose.
4. Jalankan migrasi dan seeder database.
5. Jalankan frontend React dan backend Laravel.
6. Lakukan login menggunakan akun awal yang disediakan oleh seeder.
7. Jalankan pengujian dan validasi.

Langkah-langkah di atas **belum dapat dijalankan** karena implementasi aplikasi dan Docker belum tersedia.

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
