# Arsitektur Sistem — Point of Sale Management System

> **Status:** Dokumen perencanaan. Arsitektur yang dijelaskan di sini **belum diimplementasikan** pada Tahap 1.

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
- Aktivitas sensitif direncanakan dicatat ke tabel `activity_logs`.

## 3. Arsitektur Pengembangan Lokal

Pengembangan lokal direncanakan menggunakan Docker Compose dengan layanan berikut:

| Layanan | Peran yang direncanakan |
|---|---|
| PostgreSQL | Database relasional utama |
| Laravel/PHP-FPM | Menjalankan REST API Laravel |
| React/Vite | Development server frontend |
| Caddy atau proxy pengembangan yang disetujui | Routing lokal dan paritas dengan produksi |

### Catatan pengembangan lokal

- Konfigurasi container **belum dibuat** pada Tahap 1.
- Dockerfile, `docker-compose.yml`, dan konfigurasi Caddy belum tersedia.
- Port host, nama service, dan strategi volume akan ditentukan pada tahap Docker.
- Source code Laravel dan React direncanakan menggunakan bind mount saat pengembangan.
- Database pengembangan direncanakan menggunakan volume persisten agar data tidak hilang saat container dijalankan ulang.
- File environment lokal tidak boleh dikomit ke Git.

### Ketergantungan lingkungan

- Host PHP saat ini belum memiliki ekstensi `pdo_pgsql`.
- Docker daemon belum berjalan pada saat audit Tahap 0.
- Perbaikan lingkungan tersebut akan ditangani pada tahap implementasi Docker atau konfigurasi PHP.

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
- Endpoint login dan logout harus dilindungi dari penyalahgunaan dan dicatat pada activity log.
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

### Audit

- Tabel `activity_logs` direncanakan mencatat aktivitas sensitif.
- Data sensitif seperti password, token, dan cookie tidak boleh dicatat.
- Migrasi `activity_logs` belum dibuat dan harus dikoordinasikan dengan Person 2.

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
2. **Activity log** dimiliki oleh Person 1 dan mereferensikan `users.id`.
3. **API contract** untuk autentikasi, pengguna, produk, stok, transaksi, dan laporan harus disepakati sebelum implementasi saling bergantung.
4. **Migrasi aktivitas** tidak boleh dibuat sebelum urutan migrasi dan kontrak foreign key disepakati dengan Person 2.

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
