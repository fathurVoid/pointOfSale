# Keputusan Teknis — Point of Sale Management System

> **Status:** Keputusan yang tercantum di bawah ini telah disetujui untuk ruang lingkup proyek saat ini. Fase 1 fondasi selesai; Fase 2 scaffolding development lokal sudah diimplementasikan di branch kerja (`feature/docker-local-environment`, belum di-commit/PR). Activity logging backend Phase 1 juga sudah diimplementasikan di branch kerja `feature/cashier-account-management` (belum diverifikasi/di-commit). Keputusan yang belum diselesaikan tetap tercantum terpisah dan tidak boleh dianggap final.

## 1. Ringkasan Keputusan yang Disetujui

| Topik | Keputusan yang Disetujui |
|---|---|
| Arsitektur repositori | Monorepo |
| Backend | Laravel 13 |
| Runtime PHP | PHP 8.5 |
| Frontend | React |
| Frontend tooling | Vite |
| Styling | Tailwind CSS |
| Database | PostgreSQL 18 |
| Autentikasi | Laravel Sanctum SPA Cookie Authentication |
| Arsitektur API | REST API |
| Reverse proxy | Caddy |
| Strategi branch | `main` / `develop` / `feature/*` / `fix/*` |
| Activity logging | Tabel kustom `activity_logs` |
| Migrasi users | Dimiliki oleh Person 2 |
| Migrasi database utama | Dimiliki oleh Person 2 |

## 2. Rincian Keputusan

### 2.1 Arsitektur Repositori — Monorepo

**Keputusan:** Backend dan frontend disimpan dalam satu repositori.

**Alasan:**

- Memudahkan koordinasi enam anggota tim dalam satu tempat.
- Menyederhanakan review Pull Request lintas backend dan frontend.
- Memungkinkan dokumentasi, konfigurasi Docker, dan kontrak API berada dekat dengan kode.
- Mengurangi overhead pengelolaan beberapa repositori pada tahap awal.

**Konsekuensi:**

- Perlu struktur direktori dan batas kepemilikan yang jelas.
- Perubahan lintas backend dan frontend dapat terjadi dalam satu Pull Request.
- Pipeline CI/CD harus menangani lebih dari satu teknologi.
- Konflik harus diminimalkan melalui pembagian modul dan branch yang disiplin.

### 2.2 Backend — Laravel 13

**Keputusan:** Backend menggunakan Laravel 13 sebagai REST API.

**Alasan:**

- Ekosistem Laravel mendukung autentikasi, validasi, ORM, migrasi, dan testing.
- Sanctum tersedia sebagai solusi autentikasi resmi untuk SPA.
- Struktur aplikasi mendukung pembagian domain bisnis yang jelas.

**Konsekuensi:**

- Backend harus mengikuti konvensi Laravel dan versi PHP yang kompatibel.
- Composer dan dependency backend harus dipin.
- Perubahan framework harus melalui keputusan tim.

### 2.3 Runtime PHP — PHP 8.5

**Keputusan:** Runtime backend menggunakan PHP 8.5.

**Alasan:**

- Menyelaraskan lingkungan pengembangan dan produksi pada versi PHP yang telah disetujui.
- Memanfaatkan dukungan fitur dan perbaikan keamanan pada versi tersebut.

**Konsekuensi:**

- Versi Laravel yang dipilih harus mendukung PHP 8.5.
- Host PHP saat ini belum memiliki ekstensi `pdo_pgsql`; hal ini harus diselesaikan melalui konfigurasi host atau image Docker.
- Image Docker PHP harus dipin dan diuji.

### 2.4 Frontend — React + Vite

**Keputusan:** Frontend menggunakan React dengan Vite.

**Alasan:**

- React mendukung pembangunan antarmuka berbasis komponen.
- Vite memberikan pengalaman pengembangan yang cepat dan build produksi yang efisien.
- Ekosistem React selaras dengan kebutuhan SPA dan aplikasi responsif.

**Konsekuensi:**

- Perlu konfigurasi routing, state management, dan API client.
- Perlu strategi build dan penyajian aset statis di produksi.
- Node.js dan npm harus tersedia serta dapat dijalankan di lingkungan pengembangan.

### 2.5 Styling — Tailwind CSS

**Keputusan:** Styling menggunakan Tailwind CSS.

**Alasan:**

- Mempercepat pembangunan antarmuka yang konsisten.
- Mendukung pendekatan utility-first yang mudah dikomunikasikan dalam tim.
- Mudah diintegrasikan dengan React dan Vite.

**Konsekuensi:**

- Perlu konfigurasi Tailwind dan konvensi desain.
- Perlu konsistensi penggunaan class dan komponen.
- Konfigurasi build frontend harus mencakup pemrosesan Tailwind.

### 2.6 Database — PostgreSQL 18

**Keputusan:** Database menggunakan PostgreSQL 18.

**Alasan:**

- Mendukung kebutuhan data relasional dan query analitik.
- Memiliki dukungan JSONB untuk kebutuhan activity log dan data fleksibel.
- Sesuai dengan stack yang telah disetujui tim.

**Konsekuensi:**

- Backend membutuhkan ekstensi PHP `pdo_pgsql`.
- Versi image PostgreSQL harus dipin.
- PostgreSQL produksi tidak boleh diekspos langsung ke internet.
- Perlu strategi backup, restore, dan migrasi data.

### 2.7 Autentikasi — Laravel Sanctum SPA Cookie Authentication

**Keputusan:** Autentikasi menggunakan Sanctum dengan mekanisme SPA cookie.

**Alasan:**

- Cocok untuk SPA React yang berkomunikasi dengan Laravel API.
- Memanfaatkan session cookie dan perlindungan CSRF.
- Menghindari penyimpanan token API jangka panjang di browser jika tidak diperlukan.

**Konsekuensi:**

- Konfigurasi cookie, domain, CORS, dan CSRF harus konsisten.
- Frontend dan backend perlu berada dalam konteks origin yang mendukung cookie authentication.
- Detail kebutuhan migrasi `personal_access_tokens` harus dikonfirmasi.
- Endpoint login dan logout harus diuji dengan skenario cookie dan CSRF.

### 2.8 Arsitektur API — REST API

**Keputusan:** Komunikasi frontend dan backend menggunakan REST API.

**Alasan:**

- Sederhana, mudah dipahami, dan sesuai untuk kebutuhan aplikasi CRUD dan transaksi.
- Memudahkan dokumentasi endpoint dan pengujian.
- Mendukung pemisahan frontend dan backend.

**Konsekuensi:**

- Perlu kontrak endpoint, format request/response, dan kode error yang konsisten.
- Perlu strategi versioning API jika terjadi perubahan besar.
- Perlu validasi dan otorisasi pada setiap endpoint.

### 2.9 Reverse Proxy — Caddy

**Keputusan:** Caddy digunakan sebagai reverse proxy produksi.

**Alasan:**

- Konfigurasi relatif sederhana.
- Mendukung HTTPS otomatis.
- Dapat menangani routing API dan penyajian aset statis.

**Konsekuensi:**

- Domain harus mengarah ke VPS.
- Port `80` dan `443` harus tersedia.
- Sertifikat dan konfigurasi Caddy perlu volume persisten.
- Konfigurasi Caddy belum dibuat pada Tahap 1.

### 2.10 Strategi Branch — `main` / `develop` / `feature/*` / `fix/*`

**Keputusan:** Menggunakan branch `main` untuk kode stabil, `develop` untuk integrasi, `feature/*` untuk fitur, dan `fix/*` untuk perbaikan.

**Alasan:**

- Memisahkan kode stabil dari pekerjaan yang sedang berjalan.
- Mendukung integrasi melalui Pull Request.
- Memudahkan review oleh Person 3.

**Konsekuensi:**

- Pengembangan tidak boleh dilakukan langsung di `main`.
- Setiap integrasi memerlukan Pull Request.
- Branch protection dan aturan review perlu disepakati.
- Operasi Git yang mengubah state memerlukan persetujuan eksplisit.

### 2.11 Activity Logging — Tabel Kustom `activity_logs`

**Keputusan:** Activity logging menggunakan tabel kustom `activity_logs`.

**Alasan:**

- Kebutuhan audit dapat disesuaikan dengan domain aplikasi.
- Tidak menambah dependency eksternal.
- Memudahkan pencatatan aktivitas autentikasi dan pengelolaan kasir.

**Konsekuensi:**

- Tabel dan implementasi dibuat sebagai migrasi additive oleh Person 1 pada fase activity logging backend; migrasi utama Person 2 tidak diubah.
- Migrasi harus dikoordinasikan dengan Person 2 karena mereferensikan `users.id`.
- Kebijakan retensi, privasi, dan larangan mencatat data sensitif dirinci pada bagian 2.16.
- Migrasi `activity_logs` tidak dibuat pada Fase 1 fondasi; pembuatannya dilakukan pada Phase 1 activity logging dan belum dijalankan/diverifikasi pada branch kerja.

### 2.12 Migrasi Users — Dimiliki Person 2

**Keputusan:** Migrasi tabel `users` dimiliki dan dikelola oleh Person 2.

**Alasan:**

- Menjaga kepemilikan skema database utama pada satu anggota tim.
- Menghindari konflik migrasi dan duplikasi definisi.
- Memastikan kontrak pengguna konsisten dengan modul lain.

**Konsekuensi:**

- Person 1 tidak boleh membuat atau memodifikasi migrasi `users`.
- Kontrak kolom harus disepakati sebelum autentikasi dan pengelolaan kasir diimplementasikan.
- Perubahan skema harus melalui koordinasi dan review.

### 2.13 Migrasi Database Utama — Dimiliki Person 2

**Keputusan:** Tujuh migrasi database utama dan seeder utama dimiliki Person 2.

**Alasan:**

- Menjaga konsistensi skema utama.
- Mengurangi risiko konflik antaranggota tim.
- Memusatkan tanggung jawab struktur data inti.

**Konsekuensi:**

- Person 1 hanya membuat migrasi terpisah yang menjadi tanggung jawabnya, yaitu `activity_logs`, setelah koordinasi.
- Modul lain bergantung pada skema yang disediakan Person 2.
- Perubahan skema harus dikoordinasikan lintas tim.

### 2.14 Lingkungan Development Lokal Docker (Fase 2)

**Keputusan:** Phase 2 mengimplementasikan scaffolding development lokal dengan Docker Compose.

**Rincian yang diimplementasikan (local dev):**
- Nama file Compose: `compose.yaml`.
- Service lokal: `db`, `api`, `frontend`.
- `db`: `postgres:18-alpine`, internal port `5432`, tidak dipublish ke host, volume persisten `db_data`.
- `api`: PHP 8.5 CLI image build dari `docker/php/Dockerfile`, `php artisan serve` pada `0.0.0.0:8000`, host port default `${APP_PORT:-8000}`.
- `frontend`: `node:24-bookworm-slim`, Vite dev server pada `5173`, host port default `${FRONTEND_PORT:-5173}`.
- Network internal: `pos_network`.
- Named volumes: `db_data`, `backend_vendor`, `frontend_node_modules`.
- Vite proxy dev: `/api`, `/sanctum`, `/up` -> `http://api:8000`.
- Healthcheck API menggunakan `GET /up`; `GET /api/health` adalah endpoint sementara dev-only, bukan kontrak API POS resmi.

**Alasan:**
- Menyediakan lingkungan lokal reproducible untuk tim.
- Menjaga PostgreSQL tetap internal pada jaringan Docker.
- Memudahkan integrasi frontend-backend lokal sebelum auth/business modules.

**Konsekuensi:**
- Caddy produksi **belum diimplementasikan**.
- Sanctum, RBAC, dan modul bisnis **belum diimplementasikan**.
- Konfigurasi ini khusus local development; keputusan produksi tetap terpisah.

### 2.15 Pengelolaan Akun Kasir dan Invarian Owner

**Keputusan:**
- Pengelolaan akun kasir (daftar, buat, nonaktifkan, aktifkan, reset password) hanya tersedia untuk Owner aktif melalui endpoint `/api/cashiers`.
- Beberapa Owner aktif diperbolehkan, tetapi sistem wajib selalu memiliki minimal satu Owner aktif.
- Endpoint pengelolaan kasir tidak dapat mengubah akun Owner; target non-kasir ditolak dengan HTTP `422`.
- Perubahan role/status Owner di masa depan wajib menggunakan `App\Services\OwnerInvariantGuard` di dalam transaksi database yang sama dengan perubahan tersebut.
- Tidak ada endpoint pengelolaan atau penghapusan Owner pada fase ini.
- Password kasir minimal 12 karakter dan wajib dikonfirmasi. Reset password diperbolehkan untuk kasir nonaktif.
- `app:create-owner` bersifat insert-only, mendukung beberapa Owner, menolak email duplikat, dan tidak pernah mengubah atau menonaktifkan akun yang sudah ada.
- Deaktivasi dan reset password menghapus seluruh sesi database milik kasir target.

**Invarian Owner:**
- Setiap perubahan yang dapat mengurangi jumlah Owner aktif wajib mengikuti kontrak berikut:
  - Mulai transaksi database sebelum memanggil guard.
  - Panggil `OwnerInvariantGuard` di dalam transaksi yang sama dengan perubahan.
  - Gunakan model user yang dikembalikan oleh guard.
  - Simpan tepat nilai `role`/`is_active` final yang diperiksa guard.
  - Jangan melewati guard dengan bulk update atau SQL langsung.
  - Selesaikan seluruh operasi sebelum commit; jangan memindahkannya ke transaksi lain.
- `OwnerInvariantGuard` mengambil PostgreSQL transaction-scoped advisory lock dengan key tetap `2026121401`, lalu mengunci baris user target dan menghitung Owner aktif.
- Operasi yang menurunkan jumlah Owner aktif wajib memanggil guard sebelum perubahan, di transaksi yang sama. Count tanpa lock tidak boleh digunakan sebagai pengganti.
- Urutan lock adalah advisory lock terlebih dahulu, baru row lock target. Jangan mengambil row lock target sebelum advisory lock.
- Guard memverifikasi isolasi transaksi aktual pada koneksi model `User`. Hanya `READ COMMITTED` yang diterima; level lain (misalnya `REPEATABLE READ` atau `SERIALIZABLE`) ditolak dengan `LogicException` sebelum advisory lock dan sebelum perubahan Owner. Pemeriksaan ini hanya menjalankan SQL PostgreSQL pada driver `pgsql`; driver lain melewatinya.
- `READ COMMITTED` diperlukan agar count setelah advisory lock melihat perubahan yang sudah di-commit oleh transaksi pemegang lock sebelumnya. Snapshot yang lebih lama dapat menghasilkan count basi.
- Pada driver non-PostgreSQL (misalnya SQLite), advisory lock tidak dijalankan; guard tetap menyediakan pengecekan sekuensial, tetapi tidak menjamin konkurensi lintas koneksi.
- Uji konkurensi PostgreSQL menggunakan database terisolasi `pos_test`; test tidak boleh dijalankan terhadap database development `pos`.
- Uji konkurensi memakai dua proses dengan koneksi terpisah dan membuktikan kontensi melalui `pg_locks` dan `pg_stat_activity`: advisory lock Worker A terlihat granted, advisory lock Worker B terlihat ungranted dengan wait event `Lock`/`advisory`, baru setelah itu Worker A dilepas. Test gagal bila kontensi tidak teramati, sehingga tidak dapat lulus tanpa advisory lock.

**Sesi dan atomicity:**
- Jika `SESSION_DRIVER=database` dan `SESSION_CONNECTION` sama dengan koneksi model `User`, perubahan akun dan penghapusan sesi dilakukan dalam satu transaksi dan koneksi.
- Jika `SESSION_CONNECTION` berbeda, operasi deaktivasi/reset password ditolak dengan `LogicException` sebelum perubahan akun; sistem tidak mengklaim atomicity lintas koneksi.
- Untuk driver sesi non-database, tidak ada baris sesi database yang dihapus; sesi tersebut menjadi tanggung jawab driver masing-masing.
- `remember_token` tidak dirotasi dan token Sanctum yang sudah terbit tidak dicabut oleh endpoint ini; cakupan invalidasi adalah baris sesi database milik kasir target.
- Hanya sesi milik kasir target yang dihapus.

**Alasan:**
- Mencegah lockout total saat Owner terakhir dinonaktifkan atau didemote, termasuk pada request bersamaan.
- Memisahkan pengelolaan kasir dari pengelolaan Owner.
- Menjaga konsistensi sesi setelah perubahan kredensial atau status akun.

**Konsekuensi:**
- Setiap perubahan role/status Owner di masa depan harus menambahkan guard dan test regresi.
- Konfigurasi sesi database harus menggunakan koneksi yang sama dengan koneksi aplikasi; konfigurasi berbeda akan ditolak secara eksplisit.
- Perubahan pada key advisory lock atau syarat isolasi transaksi memerlukan review khusus.

### 2.16 Activity Logging Backend — Phase 1

**Status:** Diimplementasikan di branch kerja `feature/cashier-account-management`; belum dijalankan/diverifikasi dan belum di-commit.

**Keputusan skema:**
- `activity_logs` adalah tabel kustom milik Person 1 dengan migrasi additive `2026_12_15_000001_create_activity_logs_table.php`; migrasi Person 2 tidak diubah.
- Primary key berupa bigint.
- `actor_id` nullable dan merupakan foreign key ke `users.id` dengan `restrictOnDelete()`.
- `action` maksimal 64 karakter.
- `target_type` nullable, maksimal 50 karakter.
- `target_id` nullable unsigned bigint.
- `metadata` berupa JSON nullable.
- Hanya memiliki `created_at` yang immutable; tidak memiliki `updated_at`.
- Index: `(created_at, id)`, `(actor_id, created_at)`, `(action, created_at)`, dan `(target_type, target_id, created_at)`.
- `target_type`/`target_id` adalah referensi polimorfik level aplikasi tanpa foreign key database.
- Event CLI/system menggunakan `actor_id = null`.
- Tidak ada kolom IP address atau user agent pada Phase 1.
- Tidak ada job retensi atau penghapusan otomatis.

**Event catalog Phase 1:**

| Action | Aktor | Target | Metadata schema (allowlist + constraint) |
|---|---|---|---|
| `cashier.created` | Owner melalui HTTP; `null` untuk pemanggilan service langsung | User kasir | `email` (string email valid, maks. 255), `role` (enum `cashier`, maks. 20), `is_active` (boolean) |
| `cashier.deactivated` | Owner melalui HTTP; `null` untuk pemanggilan service langsung | User kasir | `is_active` (array dengan exact key `before` boolean dan `after` boolean), `sessions_revoked` (boolean) |
| `cashier.reactivated` | Owner melalui HTTP; `null` untuk pemanggilan service langsung | User kasir | `is_active` (array dengan exact key `before` boolean dan `after` boolean) |
| `cashier.password_reset` | Owner melalui HTTP; `null` untuk pemanggilan service langsung | User kasir | `sessions_revoked` (boolean) |
| `owner.provisioned` | `null` karena berasal dari CLI | User Owner | `email` (string email valid, maks. 255), `role` (enum `owner`, maks. 20), `is_active` (boolean), `source` (enum `console`, maks. 20) |
| `auth.login` | User yang berhasil terautentikasi | User yang sama | `guard` (enum `web`, maks. 20) |
| `auth.logout` | User yang berhasil logout | User yang sama | Tidak ada key yang diizinkan; metadata disimpan sebagai `null` |

Semua key yang tercantum pada schema bersifat wajib dan tidak nullable pada Phase 1.

**Kebijakan metadata dan rahasia:**
- Metadata menggunakan allowlist eksplisit per action; setiap action memiliki schema sendiri dan tidak ada key arbitrary yang diterima. Schema divalidasi oleh validator bersama `App\Support\ActivityMetadata` yang dipakai baik saat logging (`ActivityLogger`) maupun saat serialisasi API (`ActivityLogService`).
- Key yang tidak dikenal, key yang diizinkan untuk action lain, tipe nilai yang salah, nilai `null` pada field non-nullable, nilai enum di luar daftar, email tidak valid, string melebihi batas panjang, serta nested array/object yang tidak didukung schema ditolak dengan `InvalidArgumentException` dan tidak pernah disimpan. Key atau nilai yang tidak valid tidak boleh dibuang diam-diam.
- Denylist key sensitif tetap dipertahankan sebagai defense-in-depth dan mencakup variasi snake_case, camelCase, serta nested, misalnya `password`, `password_confirmation`, `passwordConfirmation`, `remember_token`, `rememberToken`, `session_id`, `sessionId`, `access_token`, `accessToken`, `personal_access_token`, `ip_address`, dan `user_agent`. Denylist bukan mekanisme utama dan tidak dapat mendeteksi setiap nilai rahasia; proteksi utama adalah schema allowlist per action beserta validasi tipe/format/nilai.
- Tidak ada field sensitif pada schema mana pun. Password plaintext, password hash, password confirmation, token, cookie, session ID, authorization header, CSRF token, raw request body, IP address, dan user agent tidak pernah disimpan pada `activity_logs`.
- Metadata disusun eksplisit per event; model User utuh dan raw request body tidak boleh diserialisasi.
- API hanya mengembalikan metadata yang lolos validasi schema yang sama. Metadata legacy, malformed, tidak lengkap, memiliki key tambahan, atau berasal dari action yang tidak dikenal dikembalikan sebagai `null`, bukan sebagai nilai mentah atau parsial.

**Transaction dan failure semantics:**
- `ActivityLogger::record()` tidak membuka atau commit transaksi sendiri dan memakai koneksi database yang sama dengan operasi bisnis.
- Mutasi akun kasir (`create`, `deactivate`, `reactivate`, `resetPassword`) dan pencatatan activity log berada dalam transaksi yang sama. Jika pencatatan gagal, mutasi akun dan invalidasi sesi ikut rollback.
- Pembuatan Owner melalui `app:create-owner` dan pencatatan `owner.provisioned` bersifat atomik. Jika pencatatan gagal, pembuatan Owner rollback dan command mengembalikan status gagal.
- Pencatatan `auth.login` dan `auth.logout` bersifat best-effort melalui `ActivityLogger::recordSafely()`. Kegagalan dicatat ke application log, tidak mengubah response autentikasi, dan tidak membocorkan error internal ke client.
- Login gagal dan request tidak terotorisasi tidak dicatat pada Phase 1.
- Activity logging tidak menggunakan Eloquent observer dan tidak dipanggil dari seeder.

**API read-only (Owner):**
- `GET /api/activity-logs` berada di grup route `auth:sanctum`, user aktif, dan Owner-only.
- Filter: `actor_id`, `action`, `target_type`, `target_id`, `start_date`, `end_date`, dan `per_page`.
- `target_type` dapat digunakan sendiri; `target_id` mewajibkan `target_type`.
- Nilai `action` dan `target_type` dibatasi ke katalog Phase 1; tanggal divalidasi dan rentang tanggal harus konsisten.
- `per_page` default 20, minimum 1, maksimum 100; tidak ada result set tanpa batas.
- Sorting tetap: `created_at DESC`, lalu `id DESC`.
- Response memuat `data` dan `meta.current_page`, `meta.last_page`, `meta.per_page`, `meta.total`.
- Setiap record memuat `id`, `action`, `actor` (`id`, `name`, `email` saja), `target` (`type`, `id`, `label`), `metadata`, dan `created_at`. Nilai `metadata` tervalidasi terhadap schema action dan menjadi `null` jika metadata tersimpan tidak valid/legacy atau action tidak memiliki metadata.
- Actor `null` dikembalikan sebagai `null`, bukan user rekaan.
- Label target memakai nama user jika aman tersedia; jika tidak, fallback terkontrol `User #<id>`.
- API bersifat append-only: tidak ada endpoint create, update, atau delete pada Phase 1.

**Invarian dan batas kepemilikan:**
- `EnsureUserIsOwner`, `EnsureUserIsActive`, dan `OwnerInvariantGuard` tidak diubah.
- Dukungan beberapa Owner tetap berlaku; invarian minimal satu Owner aktif tidak dilemahkan.
- Migrasi, seeder, dan modul milik Person 2 tidak diubah.

**Ditunda dan belum final:**
- Kebijakan retensi, arsip, backup, dan penghapusan activity log belum ditetapkan; tidak boleh dianggap final.
- Foreign key `restrictOnDelete()` mencegah penghapusan user yang masih direferensikan sebagai aktor. Strategi penghapusan/arsip user dan log di masa depan masih memerlukan keputusan terpisah.
- Kebijakan privasi dan akses jangka panjang di luar endpoint Owner-only Phase 1 belum final.

## 3. Keputusan yang Belum Diselesaikan

Keputusan berikut belum ditetapkan dan tidak boleh dianggap final:

1. **Domain produksi dan penyedia VPS**
   - Nama domain, DNS, dan penyedia belum ditentukan.

2. **Konfigurasi Docker produksi / hardening**
   - `compose.yaml` lokal Phase 2 sudah ada, tetapi konfigurasi production Compose/image hardening, strategi build artifact, secrets management, backup/restore, dan observability belum ditentukan.
   - `docker-compose.prod.yml` (jika dipilih) belum dibuat.

3. **Konfigurasi Caddy produksi**
   - Caddy tidak digunakan pada local dev Phase 2 (local dev memakai Vite dev server + Laravel artisan serve). Konfigurasi Caddy produksi, routing, TLS, dan serving aset produksi belum diimplementasikan.

4. **Kontrak API**
   - Format response, kode error, versioning, dan dokumentasi endpoint belum ditentukan.

5. **Seeding akun Owner awal**
   - Apakah akun Owner dibuat oleh seeder Person 2 atau melalui mekanisme terpisah yang dikoordinasikan.

6. **Migrasi Sanctum**
   - Apakah `personal_access_tokens` diperlukan untuk alur SPA cookie dan siapa yang memiliki migrasinya.

7. **Penghapusan user yang direferensikan activity log**
   - Phase 1 memakai `actor_id` nullable dengan `restrictOnDelete()`, sehingga user yang masih menjadi aktor tidak dapat dihapus. Strategi penghapusan, anonimisasi, atau arsip user/log di masa depan belum ditentukan.

8. **Retensi dan backup activity log**
   - Lama penyimpanan, strategi arsip, dan backup belum ditentukan. Phase 1 tidak memiliki job retensi atau penghapusan otomatis; kebijakan ini tidak boleh dianggap final.

9. **CI/CD dan pengujian otomatis**
   - Pipeline, cakupan pengujian, dan tools belum ditentukan.

10. **Branch protection GitHub**
    - Aturan protection, reviewer wajib, dan status check belum dikonfigurasi.

11. **Lokasi dokumentasi final**
    - Dokumentasi proyek berada di repositori, sementara salinan audit eksternal berada di luar repositori. Strategi sinkronisasi belum ditentukan.

## 4. Prinsip Perubahan Keputusan

- Keputusan yang sudah disetujui tidak boleh diganti tanpa persetujuan tim.
- Keputusan baru harus dicatat di dokumen ini.
- Keputusan yang belum diselesaikan harus dibahas sebelum implementasi terkait dimulai.
- Implementasi tidak boleh mengandalkan asumsi yang tidak tercatat.
