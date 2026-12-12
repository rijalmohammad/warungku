# Rencana Pengembangan WarungKu

Rencana pembangunan bertahap untuk lini produk WarungKu: 8 iterasi, 3 produk, 36 kebutuhan fungsional.
Turunan dari `docs/SRS.pdf` (§9.3), `docs/ARCHITECTURE.md` (§14.4), dan `docs/API.md` (§7).

| | |
|---|---|
| Status | Draf rencana, siap dieksekusi |
| Cakupan | P1 Warung Basic, P2 Kafe Dine-in, P3 Cloud Kitchen |
| Durasi | 8 iterasi × 2 minggu = 16 minggu |
| Tim asumsi | 3 orang (2 backend, 1 frontend) + 1 penguji paruh waktu |
| Sumber kebenaran | SRS untuk kebutuhan, `ARCHITECTURE.md` untuk keputusan teknis, `API.md` untuk kontrak |

**Cara memakai dokumen ini.** Bagian 4 memetakan urutan iterasi. Bagian 6 adalah rincian kerja per iterasi: apa yang dibangun, endpoint mana yang hidup, dan kapan iterasi dinyatakan selesai. Bagian 7 memastikan tidak ada FR yang tertinggal. Bagian 10 memuat batas pemangkasan bila jadwal meleset.

---

## Daftar isi

1. [Ringkasan pendekatan](#1-ringkasan-pendekatan)
2. [Asumsi dan batasan](#2-asumsi-dan-batasan)
3. [Prinsip pemecahan fase](#3-prinsip-pemecahan-fase)
4. [Peta fase](#4-peta-fase)
5. [Ketergantungan dan jadwal](#5-ketergantungan-dan-jadwal)
6. [Rincian per fase](#6-rincian-per-fase)
7. [Keterlacakan kebutuhan ke fase](#7-keterlacakan-kebutuhan-ke-fase)
8. [Definition of Done](#8-definition-of-done)
9. [Gerbang kualitas dan CI](#9-gerbang-kualitas-dan-ci)
10. [Strategi rilis dan batas pemangkasan](#10-strategi-rilis-dan-batas-pemangkasan)
11. [Risiko jadwal](#11-risiko-jadwal)
12. [Peran dan ritme kerja](#12-peran-dan-ritme-kerja)
13. [Lampiran: checklist per iterasi](#13-lampiran-checklist-per-iterasi)

---

## 1. Ringkasan pendekatan

WarungKu bukan tiga aplikasi, melainkan **satu aplikasi dengan tiga konfigurasi**. Karena itu urutan pengembangannya bukan "bangun P1, lalu P2, lalu P3", melainkan:

1. Bangun **platform** (konfigurasi, registry, autentikasi, amplop error) sekali di awal.
2. Bangun **modul inti** yang selalu aktif, dalam urutan yang membuat setiap iterasi bisa didemokan.
3. Tambahkan **modul fitur** sebagai potongan yang bisa dinyalakan, setelah intinya stabil.
4. Tutup dengan **pengujian tiga konfigurasi**, karena di situlah cacat variabilitas baru muncul.

Konsekuensi urutan ini:

- Rilis P1 di akhir iterasi 4, bukan iterasi 1. P1 bukan "versi kecil", melainkan konfigurasi dari mesin yang sama; mesin itu baru utuh setelah pembayaran dan laporan ada.
- Setiap iterasi menghasilkan perangkat lunak yang bisa dipakai, bukan lapisan teknik semata. Iterasi 1 memang pengecualian: hasilnya adalah pipeline dan konfigurasi yang bisa boot.
- Fitur opsional (kategori, opsi, meja, QR, dapur, loyalitas, CSV) tidak pernah menjadi prasyarat modul inti. Bila jadwal meleset, yang dipotong adalah fitur `Should`/`Could`, bukan inti.

---

## 2. Asumsi dan batasan

### 2.1 Asumsi tim dan waktu

| Aspek | Asumsi | Bila berbeda |
|---|---|---|
| Tim | 2 backend, 1 frontend; penguji bergiliran | 2 orang: gabungkan peran, tambah 4 minggu |
| Kapasitas | 5 hari kerja efektif per orang per minggu | Kurangi cakupan per iterasi, jangan tambah minggu tanpa memangkas |
| Iterasi | 2 minggu, demo di hari terakhir | Tetap 2 minggu; jangan beralih ke sprint 1 minggu |
| Review | 1 reviewer wajib per PR | Satu orang boleh review, tetapi tidak boleh merge PR sendiri |
| Lingkungan | 1 staging auto-deploy, 1 produksi manual | Tanpa staging, uji tiga konfigurasi dipindah ke CI |

### 2.2 Batasan teknis yang mengikat rencana

| Batasan | Sumber | Dampak pada jadwal |
|---|---|---|
| Satu basis kode, monolit modular | Arsitektur D1 | Platform harus selesai lebih dulu; tidak ada modul yang boleh "sementara" menembus layer |
| Konfigurasi divalidasi saat boot | FR-CFG-01, D2 | Iterasi 1 wajib punya loader + empat aturan C1–C4, bukan sekadar file JSON |
| Route fitur mati tidak dipasang | FR-CFG-02, D3 | Registry modul masuk iterasi 1, dipakai sejak iterasi 2 |
| Semua tabel dimigrasi di semua produk | ADR-3 | Skema lengkap bisa dibuat bertahap, tetapi tidak boleh bercabang per produk |
| SSE satu instans | Arsitektur Q4 | Iterasi 3 mengasumsikan 1 instans API; scaling ditunda |
| Uang integer, total di server | NFR-08, D6 | Domain total dan poin diuji sejak iterasi 3, bukan setelah UI jadi |
| Satu semester, 27 fitur | SRS §1, R4 | Harus ada cut line (bagian 10) |

### 2.3 Di luar cakupan rencana

Refund, integrasi payment gateway, stok, akuntansi, multi-cabang, login pelanggan, dan arsip data lama. Semuanya tercatat sebagai pertanyaan terbuka di `API.md` §11 dan `ARCHITECTURE.md` §14.5, bukan pekerjaan iterasi mana pun.

---

## 3. Prinsip pemecahan fase

| # | Prinsip | Penerapan |
|---|---|---|
| 1 | **Setiap iterasi menambah satu kemampuan yang bisa dilihat pengguna.** | Iterasi 1 pengecualian: kemampuannya "produk bisa boot dengan tiga konfigurasi". |
| 2 | **Kontrak API dibekukan sebelum UI memakainya.** | `API.md` sudah ada; perubahan kontrak harus lewat PR dokumen yang disetujui sebelum kode. |
| 3 | **Domain uang lebih dulu daripada layar pembayaran.** | Total, kembalian, dan lunas diuji unit sebelum tombol bayar dibuat. |
| 4 | **Fitur opsional masuk setelah jalur intinya terbukti.** | Loyalitas tidak boleh menahan rilis P1. |
| 5 | **Satu iterasi, satu tema.** | Tidak mencampur "pembayaran" dan "QR meja" dalam satu iterasi. |
| 6 | **Setiap iterasi menyentuh ketiga konfigurasi minimal satu uji.** | Produk yang tidak dipakai tetap harus bisa boot. |
| 7 | **Pemangkasan dari belakang, bukan dari tengah.** | Yang dipotong adalah fitur `Could`/`Should` terakhir, bukan pengujian atau migrasi. |
| 8 | **Tidak ada pekerjaan tanpa FR atau keputusan arsitektur.** | Task tanpa rujukan ditolak saat perencanaan iterasi. |

---

## 4. Peta fase

| Fase | Minggu | Tema | Endpoint yang hidup | FR utama | Rilis |
|---|---|---|---|---|---|
| F1 | 1–2 | Fondasi dan konfigurasi produk | `/healthz`, `/readyz` | FR-CFG-01 | — |
| F2 | 3–4 | Menu, pengguna, sesi | auth 3, config 1, menu 4, users 3, outlet 1 | FR-MENU-01, 02 · FR-USR-01, 02 · FR-CFG-02, 03 | — |
| F3 | 5–6 | Pemesanan dan pembaruan langsung | orders 5, events 1 | FR-ORD-01…04, 06 | — |
| F4 | 7–8 | Pembayaran, laporan, struk | payments 1, reports 1 | FR-PAY-01, 02, 05, 07 · FR-REP-01, 02 | **P1** |
| F5 | 9–10 | Kanal, meja, bayar di akhir | tables 4 | FR-ORD-05, 07 · FR-TBL-01, 02 · FR-PAY-06 | — |
| F6 | 11–12 | Dapur dan pesan mandiri QR | tables rotate 1, public 2 | FR-KDS-01, 02 · FR-QR-01…03 | **P2** |
| F7 | 13–14 | Fitur lanjutan dan bahasa | categories 4, options 4, customers 1, loyalty 2, outlet 1, csv 1 | FR-MENU-03, 04 · FR-PAY-03, 04 · FR-LOY-01…03 · FR-REP-03 | **P3** |
| F8 | 15–16 | Pengujian lini produk dan demo | — | Seluruh NFR | **v1.0** |

Angka endpoint mengikuti matriks `API.md` §4.2 (39 endpoint `/api`). Sebarannya: F2 = 12, F3 = 6, F4 = 2, F5 = 4, F6 = 3, F7 = 12. Sisa 0; total 39.

Urutan ini mengikuti SRS §9.3 apa adanya, dengan satu penajaman: **struk digital (FR-PAY-07) dikerjakan di F4**, bukan F7, karena struk adalah cara kasir memverifikasi kembalian dan sudah dibutuhkan produk P1.

---

## 5. Ketergantungan dan jadwal

```mermaid
flowchart LR
    F1["F1 Fondasi<br/>config + DB + CI"] --> F2["F2 Menu & pengguna"]
    F2 --> F3["F3 Pemesanan + SSE"]
    F3 --> F4["F4 Pembayaran & laporan<br/>rilis P1"]
    F4 --> F5["F5 Kanal & meja"]
    F5 --> F6["F6 Dapur & QR<br/>rilis P2"]
    F5 --> F7["F7 Fitur lanjutan<br/>rilis P3"]
    F6 --> F8["F8 Uji 3 konfigurasi<br/>demo"]
    F7 --> F8
```

Dua ketergantungan yang tidak terlihat di diagram tetapi mengikat:

- **F7 tidak menunggu F6.** Kategori, opsi, loyalitas, QRIS, dan CSV hanya bergantung pada F4/F5. Bila F6 meleset, F7 tetap bisa jalan — ini ruang manuver jadwal.
- **F8 tidak bisa memulai uji matriks penuh sebelum F7 selesai**, karena konfigurasi P3 baru lengkap saat itu. Karena itu F8 dibagi: minggu 15 untuk uji regresi dan beban, minggu 16 untuk perbaikan dan demo.

```mermaid
gantt
    title Jadwal 16 minggu
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d
    section Inti
    F1 Fondasi            :f1, 2027-01-04, 14d
    F2 Menu & pengguna    :f2, after f1, 14d
    F3 Pemesanan + SSE    :f3, after f2, 14d
    F4 Bayar & laporan    :f4, after f3, 14d
    section Variabilitas
    F5 Kanal & meja       :f5, after f4, 14d
    F6 Dapur & QR         :f6, after f5, 14d
    F7 Fitur lanjutan     :f7, after f5, 14d
    section Penutup
    F8 Uji & demo         :f8, after f7, 14d
```

Tanggal di Gantt hanya contoh; yang mengikat adalah urutan dan durasi relatif.

---

## 6. Rincian per fase

Format tiap fase: tujuan, hasil yang bisa didemokan, pekerjaan per area, endpoint, kriteria keluar, dan risiko fase.

### F1 — Fondasi dan konfigurasi produk (Minggu 1–2)

**Tujuan.** Repositori bisa di-deploy; aplikasi menolak konfigurasi produk yang tidak sah; skema inti termigrasi dari database kosong.

**Hasil demo.** Menjalankan API dengan tiga file konfigurasi; menukar satu file dengan versi yang melanggar C4 dan menunjukkan proses berhenti dengan pesan yang menyebut aturan tersebut.

| Area | Pekerjaan |
|---|---|
| Repositori | npm workspaces `server`, `web`, `shared`; TypeScript strict; ESLint + Prettier; `.env.example` |
| Platform | Amplop error, `X-Request-Id`, logger JSON, validator zod, registry modul, urutan middleware (`ARCHITECTURE.md` §9.1) |
| Konfigurasi | Skema zod untuk `ProductConfig`; loader; aturan C1–C4 sebagai fungsi murni; pesan error menyebut ID aturan |
| Data | Prisma schema seluruh kelas domain (ADR-3: semua tabel ada), migrasi awal, seed 1 outlet + 1 owner + 3 meja |
| Frontend | Vite + React + Tailwind, router, QueryClient, i18n `id`, layout shell, halaman galat |
| Operasi | Dockerfile multi-stage, `docker-compose` (API + Postgres), `/healthz`, `/readyz`, job pembersih idempotency (kerangka) |
| CI | Lint, typecheck, unit, build, boot tiga konfigurasi, migrasi + seed, deploy staging otomatis |

**Endpoint.** `/healthz`, `/readyz` (di luar `/api`).

**Kriteria keluar.**

- Tiga konfigurasi `warung-basic`, `kafe-dinein`, `cloud-kitchen` boot tanpa error.
- Empat konfigurasi negatif ditolak dengan pesan berbeda: C1 (DINE_IN tanpa TableManagement), C2 (QR tanpa TableManagement), C3 (PAY_LATER tanpa DINE_IN), C4 (DELIVERY + PAY_LATER).
- `prisma migrate deploy` pada database kosong berhasil; `prisma migrate reset` + seed juga.
- CI hijau di bawah 6 menit; staging dapat diakses lewat HTTPS.
- Uji unit aturan konfigurasi dan loader ada, dengan ID aturan di judul uji.

**Risiko fase.** Skema yang salah di awal mahal diperbaiki setelah data ada. Mitigasi: tinjau `schema.prisma` terhadap `ARCHITECTURE.md` §8.3 baris per baris sebelum migrasi pertama ditandai final.

---

### F2 — Menu, pengguna, dan sesi (Minggu 3–4)

**Tujuan.** Staf bisa masuk, pemilik bisa mengelola menu dan akun, dan klien tahu fitur apa yang aktif.

**Hasil demo.** Login sebagai pemilik, menambah item menu, menandainya habis, membuat akun kasir, lalu login sebagai kasir dan melihat menu tersebut tanpa tombol pengelolaan.

| Area | Pekerjaan |
|---|---|
| Auth | Argon2id, tabel `Session` + cookie `sid`/`csrf`, token ganda CSRF, TTL absolut 12 jam, rate limit login 10/15 menit |
| Otorisasi | Middleware RBAC (salah satu peran cukup), `403 FORBIDDEN` vs `404 FEATURE_DISABLED`, feature guard per route |
| Menu | CRUD item, soft delete, `soldOut` (kasir hanya field ini), `categoryId` opsional |
| Pengguna | Daftar, buat, ubah, nonaktifkan; `EMAIL_TAKEN`; `LAST_OWNER_REQUIRED`; nonaktif memutus sesi |
| Config | `GET /api/config` dengan `features`, `loyalty` (null bila mati), `screens` tersaring per peran |
| Outlet | `PATCH /api/outlet` untuk `name`, `address` (field QRIS/rekening menyusul di F7) |
| Frontend | Layar Login, Pengaturan menu (tabel + form + toggle habis), Pengaturan staf, navigasi dari `screens`, penanganan 401/403 terpusat |

**Endpoint.** `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /config`, `GET|POST|PATCH|DELETE /menu-items`, `GET|POST|PATCH /users`, `PATCH /outlet`.

**Kriteria keluar.**

- Setiap endpoint F2 punya uji API untuk: sukses, `401`, `403`, `404`, dan minimal satu `400` validasi.
- `GET /api/config` untuk `KITCHEN` tidak memuat `/reports` pada `screens`.
- Sesi kedaluwarsa 12 jam diuji dengan memundurkan `expiresAt` di database, bukan dengan menunggu.
- Logout menghapus baris sesi; permintaan berikutnya `401`.
- Menu item yang dihapus tidak muncul, tetapi pesanan lama (belum ada di fase ini) tetap dapat merujuk `menuItemId` — dibuktikan lewat uji skema, bukan uji API.
- Tidak ada teks UI yang ditulis langsung di `screens/` (lint i18n).

**Risiko fase.** CSRF dan cookie `Secure` sering gagal di lingkungan lokal. Mitigasi: `Secure` hanya saat `NODE_ENV=production`, dokumentasikan `https://localhost` untuk pengujian, dan tambahkan uji API yang mengirim header CSRF salah.

---

### F3 — Pemesanan dan pembaruan langsung (Minggu 5–6)

**Tujuan.** Kasir dapat membuat pesanan, mengubah item, dan memindahkan status; semua layar yang terbuka ikut berubah dalam hitungan detik.

**Hasil demo.** Dua jendela browser: kasir A membuat pesanan di jendela pertama, papan pesanan di jendela kedua menampilkan kartu baru tanpa refresh. Mematikan jaringan 30 detik saat mengirim, lalu menyalakan kembali, tidak menghasilkan dua pesanan.

| Area | Pekerjaan |
|---|---|
| Domain | `unitPrice` snapshot (harga + delta opsi), `lineTotal`, `subtotal`, `total`; tipe integer rupiah; tabel transisi status |
| Kode pesanan | Counter atomik `(day)` di `Asia/Jakarta`, format `A-NNN`, uji konkurensi |
| Pemesanan | Buat (kanal `TAKEAWAY` dulu), daftar dengan cursor, detail, ubah item saat `NEW`, ubah status |
| Idempotensi | Tabel `IdempotencyKey`, hash body, simpan respons 24 jam, `Idempotent-Replay: true`, job pembersih |
| Event | Event bus dalam proses, hub SSE, buffer 200 event, heartbeat 20 detik, replay `Last-Event-ID`, event `resync` |
| Frontend | Papan pesanan per status, layar buat/ubah pesanan (grid menu, keranjang, catatan), draf IndexedDB + `Idempotency-Key`, klien SSE dengan invalidasi query, indikator koneksi |
| Kanal | Hanya `TAKEAWAY` yang aktif di konfigurasi mana pun pada fase ini; `DINE_IN`/`DELIVERY` ditolak `CHANNEL_DISABLED` |

**Endpoint.** `GET|POST /orders`, `GET|PATCH /orders/{id}`, `POST /orders/{id}/status`, `GET /events`.

**Kriteria keluar.**

- 50 pembuatan pesanan paralel menghasilkan 50 kode unik tanpa celah.
- Uji properti total: untuk 1.000 kombinasi kuantitas/harga/delta acak, `total` selalu sama dengan rumus `API.md` §8.3 dan tidak pernah pecahan.
- Matriks transisi diuji seluruhnya, termasuk penolakan transisi diri sendiri dan `CANCELLED` sebagai final.
- Retry dengan key sama mengembalikan `201` yang sama; key sama dengan body berbeda → `409`.
- Dua browser menerima `order.created` dan `order.status_changed` < 5 detik (diukur otomatis di E2E).
- Reconnect setelah 60 detik mendapat event yang tertinggal, bukan kehilangan status.

**Risiko fase.** SSE adalah bagian paling mudah diremehkan. Mitigasi: kontrak event sudah dibekukan di `API.md` §7.11; bangun hub di hari ke-2, bukan hari ke-8; uji dengan `curl -N` sebelum UI memakainya.

---

### F4 — Pembayaran, laporan, dan rilis P1 (Minggu 7–8)

**Tujuan.** Uang masuk, kembalian benar, pesanan bisa selesai, laporan harian keluar, dan produk P1 dirilis.

**Hasil demo.** Alur lengkap P1: login → pesan bawa pulang → bayar tunai Rp50.000 untuk total Rp37.000 → kembalian Rp13.000 → selesai → laporan hari itu. Inilah skenario Gherkin SRS §5.11.

| Area | Pekerjaan |
|---|---|
| Pembayaran | `POST /orders/{id}/payments` metode `CASH`, `amount` dialokasikan, `cashReceived`, `change`, pembayaran ganda |
| Kebijakan waktu | `PaymentTimingPolicy` sebagai objek; implementasi `PAY_FIRST`; `COMPLETED ⇒ paid` |
| Status lunas | `paidAmount ≥ total`, `paid` turunan, `COMPLETED` ditolak `409 ORDER_NOT_PAID` bila belum lunas |
| Laporan | `GET /reports/sales`: jumlah pesanan, pendapatan, rata-rata, per metode, per kanal, 5 item terlaris; batas hari zona outlet |
| Struk | Data struk dari `GET /orders/{id}`; halaman struk cetak (CSS print) berisi kode, item, total, metode, kembalian |
| Frontend | Layar Pembayaran (total besar, pilihan metode, uang diterima, kembalian seketika), struk, Laporan harian, badge lunas/belum di papan |
| Konfigurasi | `warung-basic.json` difinalkan: TAKEAWAY, CASH, PAY_FIRST, laporan, `id` |

**Endpoint.** `POST /orders/{id}/payments`, `GET /reports/sales`.

**Kriteria keluar.**

- E2E Gherkin §5.11 lulus pada konfigurasi P1.
- `PAY_FIRST`: `NEW → PREPARING` sebelum bayar → `409 ORDER_NOT_PAID`; `PAY_LATER` belum diuji di fase ini karena belum ada konfigurasinya.
- Pembayaran melebihi sisa tagihan ditolak; `cashReceived < amount` ditolak; dua pembayaran (tunai + QRIS) belum berlaku karena QRIS menyusul.
- Laporan: pesanan `CANCELLED` tidak dihitung; total laporan sama dengan jumlah `Order.total` yang dihitung manual di uji.
- Batas hari diuji pada 23.59 dan 00.01 `Asia/Jakarta`.
- Tag `v0.1.0` dideploy ke staging dengan konfigurasi P1; smoke test login → pesan → bayar → laporan lulus.
- Pada konfigurasi P1, route fitur P2/P3 mengembalikan `404`.

**Risiko fase.** Zona waktu dan pembulatan adalah dua sumber bug yang mahal setelah rilis. Mitigasi: satu modul `domain/order/day.ts` dengan uji batas; larang pemakaian `Date` mentah di luar modul itu lewat aturan lint.

---

### F5 — Kanal, meja, dan bayar di akhir (Minggu 9–10)

**Tujuan.** Produk P2 bisa melayani makan di tempat dengan meja dan pembayaran setelah makan; pesan antar masuk sebagai kanal ketiga.

**Hasil demo.** Pesanan `DINE_IN` memilih meja 4, meja berubah menjadi terisi di denah, pesanan disiapkan tanpa bayar, lalu dibayar dan meja kembali kosong. Pesanan `DELIVERY` dengan ongkos kirim masuk ke total.

| Area | Pekerjaan |
|---|---|
| Meja | CRUD meja, `qrToken` 128-bit, okupansi turunan (`NEW`/`PREPARING`/`READY`), `openOrders`, `TABLE_IN_USE` |
| Kanal | `DINE_IN` wajib `tableId`; `TAKEAWAY` wajib nama; `DELIVERY` wajib empat field + `fee` masuk total; field terlarang ditolak |
| Kebijakan | Implementasi `PAY_LATER`: `NEW → PREPARING` boleh belum lunas, `COMPLETED` tetap wajib lunas |
| Validasi config | C1 (DINE_IN ⇒ TableManagement), C3 (PAY_LATER ⇒ DINE_IN), C4 (¬(DELIVERY ∧ PAY_LATER)) diuji lewat boot |
| Event | `table.changed` saat okupansi berubah |
| Frontend | Denah meja berwarna, pemilih meja di form pesanan, form antar (penerima, telepon, alamat, ongkir), filter "belum bayar", badge kanal |

**Endpoint.** `GET|POST /tables`, `PATCH|DELETE /tables/{id}`.

**Kriteria keluar.**

- Meja dengan satu pesanan `READY` tetap terisi; setelah `COMPLETED` atau `CANCELLED` menjadi kosong — diuji sebagai unit okupansi, bukan lewat UI.
- `DINE_IN` tanpa `tableId` → `400 TABLE_REQUIRED`; `DELIVERY` dengan `tableId` → `400 VALIDATION_ERROR`.
- Konfigurasi `kafe-dinein` (DINE_IN + PAY_LATER + meja) boot; konfigurasi P2 yang ditambah `DELIVERY` ditolak C4 saat boot.
- `GET /tables` untuk 30 meja selesai < 200 ms pada data seed 5.000 pesanan.
- Denah meja berubah dalam < 5 detik setelah kasir menutup pesanan (event `table.changed`).

**Risiko fase.** Okupansi turunan mudah berubah menjadi N+1 query. Mitigasi: satu query agregat `GROUP BY tableId` dengan indeks `Order(tableId, status)`; ukur di fase ini, bukan di F8.

---

### F6 — Dapur dan pesan mandiri QR, rilis P2 (Minggu 11–12)

**Tujuan.** Dapur punya layar sendiri tanpa akses kasir; pelanggan bisa memesan dari meja lewat QR; produk P2 dirilis.

**Hasil demo.** Pelanggan memindai QR meja 4, memesan, dan kartu pesanan muncul di papan kasir dengan penanda QR serta di layar dapur. Dapur menekan "Disiapkan" lalu "Siap".

| Area | Pekerjaan |
|---|---|
| RBAC dapur | `KITCHEN` hanya membaca `NEW,PREPARING`; transisi hanya `PREPARING → READY`; di luar itu `403` |
| Publik | `GET /public/tables/{token}/menu`, `POST /public/tables/{token}/orders`; tanpa sesi, tanpa `tableId` dari klien; proyeksi publik |
| Token | `qrToken` 128-bit, `qrUrl`, rotasi token, `INVALID_QR_TOKEN`, rate limit 120/30 per menit per token |
| Origin | `origin = SELF_ORDER` pada pesanan QR, penanda di papan kasir dan CSV |
| Validasi config | C2 (QR ⇒ TableManagement) diuji lewat boot |
| Frontend | Layar dapur (kartu urut tertua, tombol dua langkah, SSE), halaman `/t/{token}` (menu, keranjang, kirim, kode pesanan), pengaturan QR meja (cetak/unduh), penanda QR di papan |

**Endpoint.** `POST /tables/{id}/qr-token/rotate`, `GET /public/tables/{token}/menu`, `POST /public/tables/{token}/orders`.

**Kriteria keluar.**

- Token meja A tidak bisa membaca atau mengubah apa pun milik meja B (NFR-07), diuji dengan dua token nyata.
- `GET /public/...` tidak membocorkan staf, pembayaran, atau pesanan lain — diperiksa dengan snapshot respons.
- `KITCHEN` meminta `GET /orders?status=COMPLETED` → `403`; meminta `PREPARING → CANCELLED` → `403`.
- Rotasi token membuat QR lama `404` seketika, sementara pesanan berjalan tetap utuh.
- Rate limit terbukti: permintaan ke-31 dalam satu menit → `429` dengan `Retry-After`.
- Tag `v0.2.0` dideploy dengan konfigurasi P2; alur QR → papan → dapur → bayar → selesai lulus E2E.

**Risiko fase.** Token QR adalah kapabilitas pembawa yang tercetak di meja (R1). Mitigasi: rate limit per token, rotasi, dan kemampuan kasir membatalkan pesanan `NEW`; catat sebagai risiko yang diterima, bukan bug.

---

### F7 — Fitur lanjutan dan rilis P3 (Minggu 13–14)

**Tujuan.** Melengkapi variabilitas yang tersisa: kategori, opsi, QRIS, transfer, loyalitas, CSV, dan bahasa Inggris; merilis P3.

**Hasil demo.** Produk P3 berbahasa Inggris dengan pesanan antar, QRIS, transfer, dan ekspor CSV. Produk P2 menukar poin pelanggan dan mencetak struk dengan potongan.

Fase ini yang terpadat, jadi dijalankan sebagai dua demo mini di dalam satu iterasi.

| Bagian | Pekerjaan |
|---|---|
| F7a — menu dan pembayaran | Kategori (CRUD + `sortOrder`), grup opsi + pilihan (CRUD, `priceDelta` masuk `unitPrice`), QRIS (gambar statis) dan `BANK_TRANSFER` (`senderName`, rekening), `PATCH /outlet` untuk `qrisImage`/`bankAccount` |
| F7b — loyalitas, ekspor, bahasa | `GET /customers?phone=`, `POST /orders/{id}/loyalty`, `PATCH /settings/loyalty`, ledger `PointEntry` (earn/redeem/reversal), CSV 21 kolom, locale `en` |
| Frontend | Pengaturan kategori & opsi, pembayaran QRIS/transfer, panel loyalitas di layar pembayaran, tombol CSV, pengaturan outlet, pemilih bahasa dari config |

**Endpoint.** `GET|POST|PATCH|DELETE /categories`, `GET|POST /menu-items/{id}/option-groups`, `PATCH|DELETE /option-groups/{id}`, `GET /customers`, `POST /orders/{id}/loyalty`, `PATCH /settings/loyalty`, `GET /reports/orders.csv`.

**Kriteria keluar.**

- Opsi wajib yang tidak dipilih → `400 OPTION_REQUIRED`; pilihan milik item lain → `400 OPTION_CHOICE_INVALID`.
- Poin: `floor(total / rupiahPerPoint)` dihitung sekali saat lunas; tukar dibatasi 50%; `Customer.points` selalu sama dengan jumlah `PointEntry` (uji properti).
- CSV diverifikasi 21 kolom per baris, BOM UTF-8, RFC 4180 untuk koma dan kutip, `CANCELLED` tidak ikut.
- `en` hanya mengubah teks; angka, tanggal, dan enum tetap sama. Lint i18n gagal bila ada literal di `screens/`.
- Konfigurasi `cloud-kitchen` boot dengan DELIVERY + PAY_FIRST + QRIS + transfer + CSV + `en`.
- Tag `v0.3.0` dideploy; ketiga produk hidup berdampingan di staging.

**Risiko fase.** Terlalu banyak fitur untuk 2 minggu. Mitigasi: kerjakan F7a sampai selesai sebelum menyentuh F7b; bila hari ke-10 masih di F7a, aktifkan cut line (bagian 10) segera, jangan menunda keputusan ke F8.

---

### F8 — Pengujian lini produk dan demo (Minggu 15–16)

**Tujuan.** Membuktikan ketiga konfigurasi berjalan dari satu basis kode, memperbaiki sisa cacat, dan menyiapkan demo akhir.

| Area | Pekerjaan |
|---|---|
| Matriks uji | Pipeline tiga konfigurasi: API + E2E per produk, uji negatif fitur mati `404` dan peran salah `403` |
| Beban | k6: 300 pesanan/hari, puncak 20 pesanan/menit, p95 < 1 detik |
| NFR | Responsif 360×640 dan 1280×800 tanpa scroll horizontal; sesi 12 jam; offline 30 detik; kontras dan label form; cakupan ≥ 70% |
| Perbaikan | Bug bash satu hari, prioritas P0/P1, perbaikan regresi |
| Dokumen | Sinkronkan `API.md` dan `ARCHITECTURE.md` dengan implementasi; runbook deploy, backup, dan rotasi token |
| Demo | Skrip demo 10 menit untuk tiga produk, latihan dua kali, data seed yang bersih |

**Kriteria keluar.**

- Tiga pipeline hijau berurutan pada commit yang sama.
- Tidak ada bug P0/P1 terbuka; P2 terdokumentasi.
- p95 < 1 detik pada uji beban; tidak ada error 5xx.
- Uji matriks membuktikan produk P1 tidak memasang route P2/P3.
- Demo berjalan dua kali tanpa langkah manual di luar skrip.
- Tag `v1.0.0`.

**Risiko fase.** Waktu habis untuk perbaikan karena uji matriks baru dijalankan sekarang. Mitigasi: matriks sudah dijalankan bertahap sejak F4 (P1), F6 (P2), F7 (P3); F8 hanya menjalankan versi lengkapnya.

---

## 7. Keterlacakan kebutuhan ke fase

### 7.1 Kebutuhan fungsional

Prioritas mengikuti kolom SRS §5. `Must` tidak boleh dipotong. Fase adalah saat FR dinyatakan **selesai dan teruji**, bukan saat kodenya mulai ditulis.

| FR | Prioritas | Fase | Bukti selesai |
|---|---|---|---|
| FR-MENU-01 | Must | F2 | CRUD item + soft delete; uji API 4 metode |
| FR-MENU-02 | Must | F2, F3 | Toggle `soldOut`; penolakan `MENU_ITEM_UNAVAILABLE` saat memesan |
| FR-MENU-03 | Should | F7 | CRUD kategori + `sortOrder`; item tanpa kategori tetap sah |
| FR-MENU-04 | Should | F7 | Grup opsi + pilihan; `priceDelta` masuk `unitPrice` |
| FR-ORD-01 | Must | F3 | Buat pesanan dengan kanal aktif |
| FR-ORD-02 | Must | F3 | Kode `A-NNN` unik per hari; uji konkurensi |
| FR-ORD-03 | Must | F3 | Transisi `NEW→PREPARING→READY` |
| FR-ORD-04 | Should | F3 | `PATCH /orders/{id}` saat `NEW` dan belum ada pembayaran |
| FR-ORD-05 | Must | F5 | `DINE_IN` wajib `tableId`, tervalidasi C1 |
| FR-ORD-06 | Must | F3 | `TAKEAWAY` wajib `customerName` |
| FR-ORD-07 | Must | F5 | `DELIVERY` wajib penerima/telepon/alamat/ongkir |
| FR-TBL-01 | Must | F5 | CRUD meja |
| FR-TBL-02 | Must | F5 | Okupansi turunan + `openOrders` |
| FR-QR-01 | Must | F6 | Token QR per meja + rotasi + halaman cetak |
| FR-QR-02 | Must | F6 | Menu publik dan pesanan publik dari token |
| FR-QR-03 | Should | F6 | `origin = SELF_ORDER` + penanda di papan |
| FR-KDS-01 | Must | F6 | `KITCHEN` membaca `NEW,PREPARING` |
| FR-KDS-02 | Must | F6 | `PREPARING → READY` oleh dapur |
| FR-PAY-01 | Must | F4 | Catat pembayaran |
| FR-PAY-02 | Must | F4 | `cashReceived` dan `change` |
| FR-PAY-03 | Should | F7 | Gambar QRIS dari config + metode `QRIS` |
| FR-PAY-04 | Could | F7 | Rekening outlet + `senderName` |
| FR-PAY-05 | Must | F4 | `PAY_FIRST` menahan `PREPARING` |
| FR-PAY-06 | Must | F5 | `PAY_LATER` mengizinkan persiapan sebelum lunas |
| FR-PAY-07 | Should | F4 | Struk digital dari data pesanan |
| FR-LOY-01 | Must | F7 | Pasang pelanggan saat pembayaran |
| FR-LOY-02 | Must | F7 | Perolehan 1 poin / Rp10.000 |
| FR-LOY-03 | Should | F7 | Tukar poin, batas 50%, pengaturan dapat diubah |
| FR-REP-01 | Must | F4 | Laporan harian |
| FR-REP-02 | Should | F4 | Rentang tanggal |
| FR-REP-03 | Must | F7 | Ekspor CSV 21 kolom |
| FR-USR-01 | Must | F2 | Buat, ubah, nonaktifkan akun |
| FR-USR-02 | Must | F2 | RBAC di setiap endpoint + layar |
| FR-CFG-01 | Must | F1 | Loader + validasi C1–C4 saat boot |
| FR-CFG-02 | Must | F2 | Route dan layar fitur mati tidak ada |
| FR-CFG-03 | Should | F2, F7 | `id` di F2, `en` di F7 |

Ringkasan: 26 `Must`, 9 `Should`, 1 `Could`. Seluruh `Must` selesai paling lambat F7, sehingga rilis P1 (F4) dan P2 (F6) tetap utuh walau F7 dipangkas.

### 7.2 Endpoint

| Fase | Endpoint | Jumlah |
|---|---|---|
| F2 | auth (3), config (1), menu-items (4), users (3), outlet (1) | 12 |
| F3 | orders (5), events (1) | 6 |
| F4 | payments (1), reports/sales (1) | 2 |
| F5 | tables (4) | 4 |
| F6 | qr-token rotate (1), public menu (1), public orders (1) | 3 |
| F7 | categories (4), option-groups (4), customers (1), loyalty (1), settings (1), csv (1) | 12 |

### 7.3 Layar

| Layar | Fase | Catatan |
|---|---|---|
| Login | F2 | Termasuk pemulihan sesi lewat `GET /auth/me` |
| Pengaturan menu | F2 → F7 | F2: item. F7: kategori dan grup opsi |
| Pengaturan staf dan outlet | F2 → F7 | F2: akun, nama, alamat. F7: QRIS, rekening, QR meja |
| Papan pesanan | F3 | Filter belum bayar dan penanda QR menyusul |
| Buat / ubah pesanan | F3 → F5 | F3: bawa pulang. F5: meja dan antar |
| Pembayaran | F4 → F7 | F4: tunai. F7: QRIS, transfer, loyalitas |
| Laporan penjualan | F4 → F7 | F4: harian. F7: CSV |
| Denah meja | F5 | |
| Layar dapur | F6 | |
| Halaman pesan mandiri | F6 | Publik, tanpa sesi |

---

## 8. Definition of Done

Definisi selesai berlaku berlapis. Sebuah task tidak dianggap selesai karena "kodenya jalan".

### 8.1 Task

- Ada rujukan FR atau keputusan arsitektur di judul PR.
- Kode lolos lint, typecheck, dan unit test setempat.
- Perubahan skema disertai migrasi, bukan `db push`.
- Tidak ada `TODO` tanpa tiket dan pemilik.

### 8.2 Endpoint

- Bentuk request dan respons persis `API.md` §7; perbedaan kontrak berarti PR dokumen lebih dulu.
- Semua kode error pada tabel endpoint punya uji: minimal satu kasus sukses dan satu kasus gagal per kode.
- Uji peran: setiap peran yang disebut diuji, termasuk yang ditolak.
- Uji fitur: endpoint fitur opsional diuji `404` pada konfigurasi yang mematikannya.
- Uang tidak pernah berupa pecahan atau string berformat di respons.

### 8.3 Iterasi

- Seluruh kriteria keluar fase terpenuhi dan dibuktikan di CI, bukan hanya di laptop.
- Demo berjalan di staging dengan konfigurasi yang relevan.
- Migrasi diuji dari database kosong.
- Dokumen (`API.md`, `ARCHITECTURE.md`) diperbarui bila ada penyimpangan; penyimpangan tanpa catatan dianggap belum selesai.
- Retrospektif singkat: satu hal yang dipertahankan, satu hal yang diubah.

### 8.4 Rilis produk

- Konfigurasi produk yang dirilis lolos validator dan seluruh uji matriksnya.
- Route fitur yang tidak dipilih mengembalikan `404`, bukan `403` atau `500`.
- Smoke test manual pada lingkungan baru: login, pesan, bayar, laporan.
- Tag versi dan catatan rilis singkat berisi FR yang tercakup dan yang ditunda.

---

## 9. Gerbang kualitas dan CI

### 9.1 Pipeline

```mermaid
flowchart LR
    A["Push / PR"] --> B["Lint + typecheck"]
    B --> C["Unit domain + platform"]
    C --> D["Migrasi + seed di DB kosong"]
    D --> E["API test per konfigurasi"]
    E --> F["Build server + web"]
    F --> G{"Cabang utama?"}
    G -->|ya| H["Deploy staging"]
    G -->|tidak| I["Selesai"]
    H --> J["E2E smoke per produk"]
```

### 9.2 Gerbang wajib

| Gerbang | Ambang | Sejak |
|---|---|---|
| Cakupan `src/domain` dan `**/service.ts` | ≥ 70% | F2 |
| Uji API per endpoint | 100% endpoint terdaftar punya uji | F2 |
| Boot tiga konfigurasi | ketiganya hidup | F1 |
| Uji negatif fitur mati | minimal satu per fitur opsional | F4 |
| p95 beban | < 1 detik | F4 (ringan), F8 (penuh) |
| Waktu CI | < 10 menit | F1 |
| Lint i18n | 0 literal teks di `screens/` | F2 |

### 9.3 Uji yang tidak boleh ditunda

| Uji | Fase | Alasan |
|---|---|---|
| Konkurensi kode pesanan | F3 | Bugnya hanya muncul di produksi dan sulit direproduksi |
| Properti total dan kembalian | F3–F4 | Inti NFR-08; sekali salah, laporan dan poin ikut salah |
| Batas hari 23.59/00.01 | F4 | Menyentuh kode, laporan, dan poin sekaligus |
| Idempotensi offline 30 detik | F3 | Janji NFR-05; hanya bisa diuji dengan dua konteks browser |
| Token meja A vs B | F6 | NFR-07; kebocoran data antar meja |
| Matriks tiga konfigurasi | F4, F6, F7, F8 | Satu-satunya cara membuktikan variabilitas |

---

## 10. Strategi rilis dan batas pemangkasan

### 10.1 Titik rilis

| Rilis | Akhir fase | Isi | Syarat |
|---|---|---|---|
| `v0.1.0` P1 | F4 | Bawa pulang, tunai, bayar di awal, laporan harian, struk | Semua `Must` P1 hijau |
| `v0.2.0` P2 | F6 | Dine-in, meja, bayar di akhir, dapur, QR | P1 tetap hijau (regresi) |
| `v0.3.0` P3 | F7 | Antar, QRIS, transfer, loyalitas, CSV, Inggris | P1 dan P2 tetap hijau |
| `v1.0.0` | F8 | Seluruh lini produk teruji | Tiga pipeline hijau, tanpa P0/P1 |

### 10.2 Urutan pemangkasan

Bila jadwal meleset, potong dari atas ke bawah. Jangan pernah memotong migrasi, RBAC, uji uang, atau uji matriks.

| Urutan | Yang dipotong | Dampak | Kompensasi |
|---|---|---|---|
| 1 | Bahasa Inggris (FR-CFG-03 `en`) | P3 tidak sesuai konfigurasi contoh | Rilis P3 dengan `id`; catat penyimpangan |
| 2 | Transfer bank (FR-PAY-04, `Could`) | P3 kehilangan satu metode | Sembunyikan dari konfigurasi P3 |
| 3 | Tukar poin (FR-LOY-03, `Should`) | Hanya perolehan poin yang jalan | Nonaktifkan tombol tukar |
| 4 | Ekspor CSV (FR-REP-03, `Must`) | **Tidak boleh** — cari waktu lain | Pindahkan ke F8 minggu 15 |
| 5 | Opsi item (FR-MENU-04) | Kafe kehilangan variasi menu | Tetap kirim `optionGroups: []` |
| 6 | Pesan mandiri QR (FR-QR-02) | P2 tidak lengkap | Tunda rilis P2, jangan rilis setengah |

Batas keras: **P1 harus rilis di F4.** Bila F4 meleset, potong fitur F2/F3 yang `Should` (mis. `PATCH /users` lanjutan, ubah pesanan), bukan pembayaran atau laporan.

### 10.3 Cadangan waktu

Tidak ada buffer terpisah di Gantt. Buffer diambil dari dua tempat: F7 yang tidak bergantung pada F6, dan minggu 15 F8 yang boleh dipakai untuk mengejar fitur tertunda sebelum minggu 16 khusus perbaikan dan demo.

---

## 11. Risiko jadwal

| # | Risiko | Gejala awal | Mitigasi | Pemilik |
|---|---|---|---|---|
| J1 | F1 molor karena skema dan config dirancang berlebihan | Hari ke-7 belum bisa boot | Batasi F1 pada tabel yang dipakai F2–F4; tabel fitur ditambah lewat migrasi lanjutan (ADR-3 tetap) | Backend |
| J2 | UI menunggu kontrak API | Frontend menganggur di F3 | Kontrak sudah ada di `API.md`; frontend memakai mock dari contoh JSON | Frontend |
| J3 | SSE dianggap mudah | Reconnect tidak diuji | Hub dibangun hari ke-2 F3; uji `curl -N` sebelum UI | Backend |
| J4 | Zona waktu salah | Laporan beda sehari | Modul hari tunggal + uji batas di F4 | Backend |
| J5 | F7 kelebihan beban | Hari ke-8 masih di F7a | Jalankan cut line 1–3 lebih awal; dua demo mini | Keduanya |
| J6 | Uji matriks baru di F8 | Banyak bug muncul serentak | Matriks bertahap: P1 di F4, P2 di F6, P3 di F7 | Penguji |
| J7 | Satu orang sakit / hilang | PR menumpuk | Tidak ada modul yang dimiliki satu orang; pasangan review wajib | Semua |
| J8 | Lingkup bertambah dari dosen/penguji | Permintaan di luar 36 FR | Catat di `API.md` §11, jadwalkan hanya bila menggantikan item lain | Ketua tim |

Aturan lingkup: **tidak ada fitur baru setelah F6 dimulai**, kecuali menggantikan item yang dipotong dan disetujui semua orang.

---

## 12. Peran dan ritme kerja

### 12.1 Peran

| Peran | Tanggung jawab | Fokus fase |
|---|---|---|
| Backend A | Platform, config, auth, RBAC, observability | F1, F2, F6 |
| Backend B | Domain uang, pesanan, pembayaran, laporan, loyalitas | F3, F4, F7 |
| Frontend | Seluruh layar staf + halaman publik, state, SSE client, i18n | F2–F7 |
| Penguji (paruh waktu) | Uji API, E2E, matriks konfigurasi, beban | F4, F6, F8 |
| Ketua tim | Prioritas, cut line, demo, sinkronisasi dokumen | Semua |

Bila tim hanya dua orang, backend B merangkap frontend setelah F4, dan pengujian bergiliran setiap Jumat.

### 12.2 Ritme

| Ritme | Waktu | Keluaran |
|---|---|---|
| Perencanaan iterasi | Hari 1 pagi, 90 menit | Daftar task dengan rujukan FR, pemilik, dan kriteria terima |
| Sinkronisasi harian | 15 menit | Hambatan, bukan laporan status |
| Review PR | Maksimal 1 hari kerja | PR ≤ 400 baris; PR besar dipecah |
| Demo internal | Hari 8–9 | Alur yang bisa dijalankan, bukan slide |
| Demo iterasi | Hari 10 | Skenario yang sama dengan kriteria keluar |
| Retrospektif | Hari 10, 30 menit | Satu pertahankan, satu ubah |

### 12.3 Aturan cabang

- `main` selalu dapat di-deploy.
- Cabang fitur berumur ≤ 3 hari; rebase, bukan merge dari `main` berulang.
- Migrasi database digabung lebih dulu, lalu kode yang memakainya; migrasi harus kompatibel dengan kode versi sebelumnya selama satu deploy.
- Setiap PR yang mengubah kontrak API wajib menyentuh `docs/API.md` di PR yang sama.

---

## 13. Lampiran: checklist per iterasi

### F1

- [ ] Workspace, lint, typecheck, test berjalan
- [ ] Skema Prisma seluruh kelas domain + migrasi awal
- [ ] Loader + skema config + aturan C1–C4 dengan uji positif/negatif
- [ ] Amplop error, `X-Request-Id`, logger
- [ ] `/healthz`, `/readyz`
- [ ] Dockerfile, compose, staging auto-deploy
- [ ] Tiga konfigurasi boot di CI

### F2

- [ ] Login, logout, `me`, sesi 12 jam, CSRF
- [ ] RBAC + feature guard
- [ ] Menu CRUD + soft delete + `soldOut`
- [ ] Pengguna: daftar, buat, ubah, nonaktifkan, `LAST_OWNER_REQUIRED`
- [ ] `GET /config` dengan `screens` tersaring
- [ ] `PATCH /outlet` (nama, alamat)
- [ ] Layar Login, Pengaturan menu, Pengaturan staf
- [ ] Lint i18n aktif

### F3

- [ ] Domain total + snapshot harga + uji properti
- [ ] Kode pesanan atomik + uji 50 paralel
- [ ] Orders: list, create, detail, patch, status
- [ ] Idempotensi + job pembersih
- [ ] SSE hub + replay + heartbeat
- [ ] Papan pesanan, form pesanan, draf IndexedDB
- [ ] E2E dua browser < 5 detik

### F4

- [ ] Pembayaran tunai + kembalian
- [ ] `PAY_FIRST` + `COMPLETED ⇒ paid`
- [ ] Laporan harian + batas hari
- [ ] Struk cetak
- [ ] E2E Gherkin §5.11
- [ ] `warung-basic.json` final
- [ ] Tag `v0.1.0` + smoke test

### F5

- [ ] CRUD meja + token QR
- [ ] Okupansi turunan + `table.changed`
- [ ] `DINE_IN`, `DELIVERY`, validasi field per kanal
- [ ] `PAY_LATER`
- [ ] C1/C3/C4 diuji lewat boot
- [ ] Denah meja + form antar

### F6

- [ ] RBAC dapur terbatas
- [ ] Route publik + proyeksi aman + rate limit
- [ ] Rotasi token QR
- [ ] `origin = SELF_ORDER` + penanda
- [ ] Layar dapur, halaman `/t/{token}`, cetak QR
- [ ] Uji token A vs B
- [ ] Tag `v0.2.0`

### F7

- [ ] Kategori + `sortOrder`
- [ ] Grup opsi + pilihan + `priceDelta`
- [ ] QRIS + transfer + `PATCH /outlet` lanjutan
- [ ] Loyalitas: earn, redeem, reversal, pengaturan
- [ ] CSV 21 kolom + RFC 4180
- [ ] `en` + lint i18n
- [ ] Tag `v0.3.0`

### F8

- [ ] Matriks tiga konfigurasi penuh
- [ ] Uji beban + p95
- [ ] NFR: responsif, sesi, offline, kontras
- [ ] Bug bash + perbaikan
- [ ] Sinkronisasi dokumen + runbook
- [ ] Latihan demo dua kali
- [ ] Tag `v1.0.0`

---

*Dokumen ini rencana, bukan kontrak. Bila implementasi menuntut urutan berbeda, yang berubah adalah jadwal; yang tidak berubah adalah 26 kebutuhan `Must` dan tiga titik rilis.*
