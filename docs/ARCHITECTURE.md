# Arsitektur Sistem WarungKu

Dokumen arsitektur untuk lini produk perangkat lunak (SPL) WarungKu.
Turunan langsung dari `docs/SRS.pdf` (SRS: Lini Produk Pemesanan Restoran WarungKu, 12 Desember 2026).

| | |
|---|---|
| Status | Draf arsitektur, siap ditinjau |
| Cakupan | Seluruh lini produk P1, P2, P3 |
| Pembaca | Mahasiswa pengembang, dosen sebagai product owner, penguji |
| Bahasa | Prosa Bahasa Indonesia; nama kelas, endpoint, dan kode dalam bahasa Inggris mengikuti SRS |

---

## Daftar isi

1. [Tujuan dan ruang lingkup](#1-tujuan-dan-ruang-lingkup)
2. [Penggerak arsitektur](#2-penggerak-arsitektur)
3. [Gaya arsitektur](#3-gaya-arsitektur)
4. [Konteks sistem (C4 L1)](#4-konteks-sistem-c4-l1)
5. [Container (C4 L2)](#5-container-c4-l2)
6. [Komponen backend (C4 L3)](#6-komponen-backend-c4-l3)
7. [Mekanisme variabilitas](#7-mekanisme-variabilitas)
8. [Model data dan persistensi](#8-model-data-dan-persistensi)
9. [API, autentikasi, dan otorisasi](#9-api-autentikasi-dan-otorisasi)
10. [Pembaruan langsung (SSE)](#10-pembaruan-langsung-sse)
11. [Arsitektur frontend](#11-arsitektur-frontend)
12. [Deployment dan operasi](#12-deployment-dan-operasi)
13. [Strategi pengujian](#13-strategi-pengujian)
14. [Lampiran](#14-lampiran)

---

## 1. Tujuan dan ruang lingkup

Dokumen ini menjawab satu pertanyaan: **bagaimana SRS diwujudkan sebagai sistem yang berjalan, tanpa kehilangan kemampuan lini produk?**

Karena itu arsitektur harus memenuhi tiga hal sekaligus:

1. **Satu basis kode, banyak produk.** Perbedaan P1/P2/P3 tidak boleh berupa cabang kode yang berserakan, melainkan modul yang dinyalakan atau dimatikan lewat konfigurasi (NFR-09, FR-CFG-01, FR-CFG-02).
2. **Cukup sederhana untuk satu semester.** Monolit modular, satu basis data, satu pipeline deploy (bagian 2.4 SRS).
3. **Cukup ketat untuk uang.** Total, kembalian, status lunas, dan poin dihitung di server dengan tipe bilangan bulat rupiah (NFR-08).

Yang **tidak** dirancang di sini, sesuai batasan SRS:

- Integrasi payment gateway (QRIS dan transfer dicatat manual oleh kasir).
- Manajemen stok, akuntansi, penggajian, multi-cabang, dan penjadwalan kurir.
- Login pelanggan; pelanggan hanya memakai halaman publik berbasis token meja.

### 1.1 Ringkasan keputusan

| # | Keputusan | Alasan utama | Rujukan |
|---|---|---|---|
| D1 | Monolit modular dengan registri fitur | Satu semester, satu deploy, NFR-09 | §3, §7 |
| D2 | Konfigurasi produk berupa file JSON tervalidasi saat boot | Gagal cepat dan jelas (FR-CFG-01) | §7.2 |
| D3 | Route modul nonaktif tidak dipasang sama sekali | 404 otomatis, bukan `if` di dalam handler (FR-CFG-02) | §7.4 |
| D4 | Aturan bayar sebagai *policy object* | Bayar di Awal/Akhir mengubah transisi status, bukan menyalin handler | §7.5 |
| D5 | Status meja diturunkan dari pesanan terbuka | Mustahil inkonsisten (FR-TBL-02) | §8.4 |
| D6 | Uang sebagai integer rupiah, total selalu di server | NFR-08, aturan bisnis §3.3 | §8.3 |
| D7 | Kode pesanan dari counter atomik per hari | Unik tanpa balapan (FR-ORD-02) | §8.5 |
| D8 | Sesi berupa cookie opak + tabel `Session` | Bisa dicabut, 12 jam, tanpa menyimpan token di localStorage | §9.2 |
| D9 | SSE untuk pembaruan langsung | Satu arah, lebih sederhana dari WebSocket | §10 |
| D10 | Idempotency key pada pembuatan pesanan | Retry setelah koneksi putus tidak menggandakan pesanan | §9.6 |
| D11 | `Order.origin` membedakan pesanan staf dan pesanan QR | FR-QR-03 menuntut "tanda khusus" yang butuh data pendukung | §8.3 |

---

## 2. Penggerak arsitektur

### 2.1 Kebutuhan non-fungsional menjadi taktik

Setiap NFR harus punya jejak konkret di desain. Tabel berikut adalah kontrak antara SRS bagian 6 dan dokumen ini.

| NFR | Target | Taktik arsitektur | Diuji lewat |
|---|---|---|---|
| NFR-01 | p95 < 1 detik, 300 pesanan/hari | Indeks pada `Order(createdAt, status)`, query terpaginasi, tidak ada N+1 (Prisma `include` terbatas), kompilasi aset sekali di build | Uji beban dengan data contoh |
| NFR-02 | Perubahan status terlihat ≤ 5 detik | Event bus in-process + SSE siaran `order.created`, `order.status_changed`, `payment.recorded` | Dua browser Playwright |
| NFR-03 | Kasir baru selesai 3 item < 60 detik | Alur 3 layar: papan → buat pesanan → bayar; tombol utama selalu di area jempol | Uji kegunaan |
| NFR-04 | 360 px sampai 1280 px | Tailwind mobile-first, tanpa lebar minimum tetap, tanpa gulir horizontal | Cek responsif |
| NFR-05 | Putus 30 detik, draf tetap ada | Draf pesanan di IndexedDB + antrean kirim ulang + idempotency key | Uji pembatasan jaringan |
| NFR-06 | argon2/bcrypt, sesi 12 jam, HTTPS | `argon2id`, cookie `HttpOnly; Secure; SameSite=Lax`, TTL sesi di server | Tinjauan kode |
| NFR-07 | Halaman QR hanya untuk mejanya | Token 128-bit per meja; endpoint publik tidak menerima `tableId` dari klien | Uji API |
| NFR-08 | Uang integer, total di server | Tipe `Int`, `total` tidak pernah diterima dari klien, dihitung di domain | Uji unit |
| NFR-09 | Fitur opsional sebagai modul | `FeatureModule` + registri + konfigurasi, tanpa `if (feature)` di handler | Tinjauan kode |
| NFR-10 | Must punya uji, cakupan inti ≥ 70% | Vitest + Playwright, ambang cakupan di CI | Laporan CI |
| NFR-11 | Deploy otomatis, lokal satu perintah | Docker + GitHub Actions matrix per produk, `docker compose up` | Uji staging |
| NFR-12 | Semua teks dari file bahasa | i18next (klien) dan kamus server; tidak ada string UI di komponen | Tinjauan kode |

### 2.2 Batasan yang membentuk desain

- **Satu instalasi = satu outlet.** Tidak ada `outletId` di setiap tabel, tidak ada isolasi multi-tenant. `Outlet` adalah satu baris pengaturan.
- **Tanpa server di outlet.** Semua keadaan ada di cloud; klien harus tahan koneksi putus (NFR-05).
- **Harga bulat rupiah.** Tidak ada `Decimal`, tidak ada pembulatan pecahan; semua pembagian (poin) memakai `Math.floor`.
- **Konfigurasi tidak valid = aplikasi tidak jalan.** Validator berjalan sebelum server mendengarkan port.
- **Tanggal operasional memakai zona waktu outlet**, bawaan `Asia/Jakarta`. Kode pesanan dan laporan harian memakai batas hari ini, bukan UTC. Lihat §8.5 dan pertanyaan terbuka Q2.

### 2.3 Asumsi beban

| Dimensi | Nilai | Dampak desain |
|---|---|---|
| Item menu | ≤ 50 | Menu dapat dimuat seluruhnya di klien per sesi |
| Meja | ≤ 30 | Denah meja dirender tanpa virtualisasi |
| Pesanan | ± 300/hari | Satu Postgres kecil cukup; laporan harian < 1 detik |
| Staf bersamaan | ± 5 | SSE dengan ≤ 20 koneksi per instalasi |
| Retensi | tidak ditentukan | Belum ada arsip; lihat Q5 |

---

## 3. Gaya arsitektur

**Monolit modular**: satu aplikasi Node.js, satu proses, satu basis data, tetapi di dalamnya dipisah menjadi **inti** dan **modul fitur opsional** yang masing-masing mendaftarkan route, layanan domain, dan tabelnya.

```mermaid
flowchart TB
    subgraph Monolit["Satu container, satu proses Node.js 20"]
        direction TB
        HTTP["Lapisan HTTP<br/>Express, auth, RBAC, guard fitur"]
        CORE["Modul inti<br/>menu · orders · payments · reports · users · config"]
        FEAT["Modul fitur opsional<br/>categories · item-options · tables<br/>qr-self-order · kitchen-display · loyalty · csv-export"]
        DOM["Domain murni<br/>total · kode pesanan · status · poin · okupansi meja"]
        HTTP --> CORE
        HTTP --> FEAT
        CORE --> DOM
        FEAT --> DOM
    end
    CORE --> DB[(PostgreSQL 15)]
    FEAT --> DB
    BUS["Event bus in-process"] -.-> HTTP
    CORE -. terbitkan event .-> BUS
    FEAT -. terbitkan event .-> BUS
```

Yang **sengaja ditolak**:

| Alternatif | Alasan ditolak |
|---|---|
| Mikroservis per fitur | 27 fitur, 3 produk, satu semester; biaya operasional tanpa manfaat pada beban 300 pesanan/hari |
| Plugin yang dimuat saat runtime dari disk | Menambah kompleksitas build dan keamanan; konfigurasi statis per deploy sudah memenuhi NFR-09 |
| Dua basis data (satu per produk) | Satu instalasi melayani satu outlet; isolasi sudah dicapai lewat deploy terpisah |
| Frontend terpisah per produk | Menyalin layar inti 3×; kontradiksi dengan "satu basis kode" |

**Aturan ketergantungan** (ditegakkan lewat tinjauan kode dan `dependency-cruiser` bila sempat):

```
http → modules → domain → shared
domain  tidak boleh mengimpor express, prisma, atau modul lain
modules tidak boleh saling mengimpor; komunikasi lewat domain atau event bus
feature tidak boleh diimpor oleh core (arahnya selalu core → registry → feature)
```

### 3.1 Lapisan di dalam satu modul

```
modules/<nama>/
├─ routes.ts        # hanya HTTP: parse, panggil service, bentuk respons
├─ service.ts       # orkestrasi + transaksi + otorisasi domain
├─ repository.ts    # satu-satunya tempat query Prisma untuk modul ini
├─ schema.ts        # validasi zod untuk body/query
├─ events.ts        # event yang diterbitkan/didengarkan (opsional)
├─ module.ts        # deklarasi FeatureModule: id, requires, routes
└─ __tests__/       # uji service + route
```

Aturan: **route tidak menghitung uang dan tidak mengubah status**. Semua aturan bisnis ada di `domain/` agar bisa diuji tanpa database dan tanpa HTTP (mendukung NFR-10).

---

## 4. Konteks sistem (C4 L1)

```mermaid
flowchart LR
    owner["Pemilik"] --> spa
    cashier["Kasir"] --> spa
    kitchen["Staf dapur<br/>(produk dengan Layar Dapur)"] --> kds["Layar dapur<br/>(bagian SPA)"]
    customer["Pelanggan<br/>(produk dengan Pesan Mandiri QR)"] --> qr["Halaman pesan mandiri<br/>/t/{token}"]
    spa["Aplikasi web staf<br/>React SPA"] --> api
    kds --> api
    qr --> api
    api["Backend WarungKu<br/>REST /api + SSE /api/events"] --> db[("PostgreSQL 15<br/>terkelola")]
    api --> cfg[["File konfigurasi produk<br/>(read-only, satu per deploy)"]]
    bank["Aplikasi bank / QRIS outlet<br/>(di luar sistem)"] -. kasir memeriksa manual .-> cashier
```

Aktor dan haknya sesuai SRS §2.2 dan §7.1:

| Aktor | Masuk lewat | Batasan |
|---|---|---|
| Pemilik | Login staf | Semua pengaturan, laporan, akun staf |
| Kasir | Login staf | Pesanan, pembayaran, meja, pelanggan |
| Staf dapur | Login staf | Hanya layar dapur dan transisi Disiapkan→Siap |
| Pelanggan | Token QR meja, tanpa login | Hanya menu dan pembuatan pesanan untuk meja itu |

Tidak ada integrasi keluar. Satu-satunya "sistem eksternal" adalah aplikasi bank kasir, dan itu di luar batas sistem (manual).

---

## 5. Container (C4 L2)

```mermaid
flowchart TB
    subgraph Klien["Browser: laptop, tablet, ponsel (360–1280 px)"]
        direction LR
        SPA["Container: SPA staf<br/>React 18 + TypeScript + Vite<br/>Router, TanStack Query, i18next, Tailwind<br/>draf pesanan di IndexedDB"]
        PUB["Container: halaman publik QR<br/>bagian SPA yang sama, tanpa sesi"]
    end

    subgraph Cloud["Satu container per produk (Cloud Run / Render / Railway)"]
        direction TB
        API["Container: API WarungKu<br/>Node.js 20 + TypeScript + Express<br/>REST /api, SSE /api/events<br/>validator konfigurasi saat boot"]
        PRISMA["Prisma Client<br/>(di dalam proses API)"]
        API --> PRISMA
    end

    DB[("PostgreSQL 15 terkelola<br/>satu database per instalasi")]
    CFG[["config/products/*.json<br/>di-mount read-only"]]
    SECRET[["Secret: DATABASE_URL,<br/>SESSION_SECRET"]]

    SPA -->|"HTTPS /api, cookie sesi"| API
    PUB -->|"HTTPS /api/public/*"| API
    API -->|"TCP 5432, TLS"| DB
    API -->|"dibaca saat boot"| CFG
    API -->|"env"| SECRET
```

| Container | Teknologi | Tanggung jawab | Skala |
|---|---|---|---|
| SPA staf | React, TS, Vite, Tailwind, TanStack Query, i18next | 9 layar staf, gating layar dari `/api/config`, draf offline | 1 aset statis, disajikan API atau CDN |
| Halaman publik QR | SPA yang sama, rute `/t/{token}` | Menu publik, keranjang, kirim pesanan | idem |
| API | Node 20, TS, Express, Prisma | Validasi konfigurasi, autentikasi, aturan bisnis, SSE | 1 instans (lihat Q4) |
| Basis data | PostgreSQL 15 | Keadaan tunggal; sumber kebenaran | Managed, backup harian |
| Konfigurasi produk | JSON read-only | Menentukan modul yang aktif | Diganti per deploy |

**Mengapa frontend dan backend dalam satu deployment** (bukan CDN terpisah): satu URL HTTPS per outlet (§2.3), satu pipeline, satu versi. Aset statis boleh dilayani Express dengan cache `immutable`, dan itu tetap memenuhi NFR-11.

### 5.1 Alur permintaan

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (SPA)
    participant A as API Express
    participant G as Middleware
    participant S as Service
    participant D as Domain
    participant P as Prisma/Postgres
    participant E as Event bus → SSE

    B->>A: POST /api/orders (cookie sesi, Idempotency-Key)
    A->>G: requestId, log, body zod, sesi, RBAC, guard fitur
    G-->>A: ctx { staff, features, locale, txId }
    A->>S: createOrder(input, ctx)
    S->>P: BEGIN
    S->>D: hitung total, pilih prefix, validasi kanal
    D-->>S: total, code
    S->>P: INSERT order + items + opsi, counter harian
    S->>P: COMMIT
    S->>P: simpan respons idempotency
    S->>E: terbitkan order.created
    S-->>A: Order lengkap { id, code, status, total, items, ... }
    A-->>B: 201 Created
    E-->>B: event: order.created (SSE)
```

---

## 6. Komponen backend (C4 L3)

```mermaid
flowchart TB
    subgraph Platform["Platform (selalu aktif)"]
        CFG["config/: schema, loader, rules C1–C4"]
        REG["registry/: FeatureModule, topological mount"]
        HTTP["http/: errors, rbac, featureGuard, validate, idempotency"]
        AUTH["auth/: password, session, csrf"]
        EV["events/: bus, sse hub"]
        OBS["observability/: pino, requestId, health"]
        I18N["i18n/: kamus server id/en"]
    end

    subgraph Core["Modul inti (wajib di semua produk)"]
        M1["menu"]
        M2["orders"]
        M3["payments"]
        M4["reports"]
        M5["users"]
        M6["config (GET /api/config)"]
    end

    subgraph Opt["Modul fitur opsional"]
        F1["categories"]
        F2["item-options"]
        F3["tables"]
        F4["qr-self-order"]
        F5["kitchen-display"]
        F6["loyalty"]
        F7["csv-export"]
    end

    subgraph Dom["Domain murni (tanpa I/O)"]
        D1["order/totals · code · status · timing"]
        D2["payment/paid · change"]
        D3["loyalty/earn · redeem"]
        D4["table/occupancy"]
    end

    REG --> Core
    REG --> Opt
    HTTP --> Core
    HTTP --> Opt
    Core --> Dom
    Opt --> Dom
    M2 --> EV
    F5 --> EV
    M6 --> CFG
```

### 6.1 Tanggung jawab komponen inti

| Komponen | Tanggung jawab | Tidak boleh |
|---|---|---|
| `config/loader` | Baca `PRODUCT_CONFIG_PATH`, parse JSON, validasi skema, jalankan aturan C1–C4, bekukan objek konfigurasi | Menyentuh database |
| `config/rules` | Formula C1–C4 sebagai fungsi murni yang mengembalikan daftar pelanggaran berpesan bahasa manusia | Tahu HTTP |
| `registry` | Urutkan modul berdasarkan `requires`, pasang route hanya untuk modul aktif, ekspos metadata fitur | Berisi logika bisnis |
| `http/featureGuard` | Middleware per route: jika fitur pemilik route nonaktif → `404` | Mengembalikan `403` (akan membocorkan keberadaan fitur) |
| `http/rbac` | Petakan `Role` ke izin route; tolak dengan `403` | Menyembunyikan route (itu tugas guard fitur) |
| `auth` | `argon2id`, sesi 12 jam di tabel `Session`, rotasi saat login, hapus saat logout | Menyimpan kata sandi terang |
| `events/bus` | `emit(type, payload)` in-process, nomor urut monoton, buffer 200 event terakhir untuk replay SSE | Menyimpan event ke database |
| `observability` | Log JSON pino dengan `requestId`, `staffId`, `route`, `durationMs`; `/healthz`, `/readyz` | Mencatat isi kata sandi atau token |
| `reports` | Agregasi SQL untuk laporan harian; abaikan pesanan `CANCELLED` | Menghitung ulang total pesanan |

### 6.2 Kontrak modul fitur

Setiap fitur opsional adalah satu modul yang mendeklarasikan dirinya. Registri tidak tahu isi modul.

```ts
// src/platform/registry/types.ts
export type FeatureId =
  | 'menuCategories' | 'itemOptions' | 'tableManagement'
  | 'qrSelfOrder' | 'kitchenDisplay' | 'loyaltyPoints' | 'csvExport';

export interface FeatureModule {
  /** Nama kunci di konfigurasi produk. */
  id: FeatureId;
  /** Fitur lain yang harus aktif lebih dulu (mis. qrSelfOrder → tableManagement). */
  requires?: FeatureId[];
  /** Route yang hanya dipasang jika fitur aktif. */
  router?: (ctx: AppContext) => Router;
  /** Komponen UI yang dikirim ke frontend lewat GET /api/config. */
  screens?: ScreenContribution[];
  /** Kunci i18n tambahan, digabung saat boot. */
  i18n?: Partial<Record<Locale, Record<string, string>>>;
  /** Dipanggil sekali setelah semua modul terpasang (mis. berlangganan event). */
  onStart?: (ctx: AppContext) => void;
}
```

Contoh deklarasi (modul loyalitas):

```ts
export const loyaltyModule: FeatureModule = {
  id: 'loyaltyPoints',
  router: (ctx) => {
    const r = Router();
    r.get('/customers', requireRole('CASHIER'), searchCustomer(ctx));
    r.post('/orders/:id/loyalty', requireRole('CASHIER'), applyLoyalty(ctx));
    r.patch('/settings/loyalty', requireRole('OWNER'), updateLoyaltySettings(ctx));
    return r;
  },
  // Tidak punya layar sendiri: loyalitas tampil sebagai panel di layar Pembayaran
  // dan bagian dari Pengaturan outlet.
  i18n: { id: { 'loyalty.title': 'Poin Loyalitas' }, en: { 'loyalty.title': 'Loyalty Points' } },
};
```

Konsekuensi penting: menambah fitur baru = menambah satu folder + satu baris di daftar modul + kunci konfigurasi. Tidak ada perubahan di `app.ts` selain registrasi daftar.

---

## 7. Mekanisme variabilitas

Ini bagian yang membedakan WarungKu dari aplikasi restoran biasa, jadi dirancang paling eksplisit.

### 7.1 Rantai dari konfigurasi ke perilaku

```mermaid
flowchart LR
    F["config/products/kafe-dinein.json"] --> L["loader<br/>baca + parse"]
    L --> S["validasi skema<br/>(zod)"]
    S -->|gagal| X["exit(1) + daftar field salah"]
    S --> R["aturan C1–C4"]
    R -->|dilanggar| Y["exit(1) + 'Pesan Mandiri QR<br/>membutuhkan Makan di Tempat'"]
    R -->|lolos| C["ProductConfig beku"]
    C --> REG["registri: pasang modul aktif"]
    C --> POL["policy: kanal, metode, waktu bayar, bahasa"]
    C --> API["GET /api/config"]
    API --> UI["SPA: router + navigasi + label"]
```

Validasi terjadi **sebelum** `app.listen()`. Bila konfigurasi salah, proses keluar dengan kode ≠ 0 dan pesan menyebut ID aturan yang dilanggar — persis tuntutan FR-CFG-01.

### 7.2 Skema konfigurasi

```jsonc
{
  "product": "Kafe Dine-in",
  "version": 1,
  "outletTz": "Asia/Jakarta",              // dikirim sebagai `timezone` di GET /api/config
  "features": {
    "menuCategories": true,
    "itemOptions": true,
    "channels": ["DINE_IN", "TAKEAWAY"],   // OR: minimal satu
    "tableManagement": true,
    "qrSelfOrder": true,
    "kitchenDisplay": true,
    "paymentMethods": ["CASH", "QRIS"],    // CASH wajib
    "paymentTiming": "PAY_LATER",          // XOR: PAY_FIRST | PAY_LATER
    "loyaltyPoints": true,
    "csvExport": false,
    "language": "id"                       // XOR: id | en
  },
  // Hanya dibaca saat seed; setelah itu nilai hidup ada di tabel Setting
  // dan diubah pemilik lewat PATCH /api/settings/loyalty.
  "loyalty": {
    "rupiahPerPoint": 10000,
    "pointValue": 100,
    "maxRedeemPercent": 50
  }
}
```

Aturan validasi:

| Lapis | Aturan | Pesan saat gagal |
|---|---|---|
| Skema | `channels` minimal 1, `paymentMethods` harus memuat `CASH`, `paymentTiming` dan `language` tepat satu nilai | `"paymentMethods harus memuat CASH"` |
| Skema | `loyalty` hanya boleh ada bila `loyaltyPoints = true`; `rupiahPerPoint` 1000–100000, `pointValue` 1–1000, `maxRedeemPercent` 1–50 | `"maxRedeemPercent harus 1–50"` |
| C1 | `DINE_IN ⇒ tableManagement` | `"Makan di Tempat membutuhkan Manajemen Meja"` |
| C2 | `qrSelfOrder ⇒ DINE_IN` | `"Pesan Mandiri QR membutuhkan Makan di Tempat"` |
| C3 | `PAY_LATER ⇒ DINE_IN` | `"Bayar di Akhir membutuhkan Makan di Tempat"` |
| C4 | `¬(DELIVERY ∧ PAY_LATER)` | `"Pesan Antar tidak boleh bersama Bayar di Akhir"` |

Implementasi aturan sebagai fungsi murni (mudah diuji, mudah ditambah):

```ts
const RULES: Rule[] = [
  { id: 'C1', test: (c) => !has(c, 'DINE_IN') || c.features.tableManagement,
    message: 'Makan di Tempat membutuhkan Manajemen Meja' },
  { id: 'C2', test: (c) => !c.features.qrSelfOrder || has(c, 'DINE_IN'),
    message: 'Pesan Mandiri QR membutuhkan Makan di Tempat' },
  { id: 'C3', test: (c) => c.features.paymentTiming !== 'PAY_LATER' || has(c, 'DINE_IN'),
    message: 'Bayar di Akhir membutuhkan Makan di Tempat' },
  { id: 'C4', test: (c) => !(has(c, 'DELIVERY') && c.features.paymentTiming === 'PAY_LATER'),
    message: 'Pesan Antar tidak boleh bersama Bayar di Akhir' },
];
```

### 7.3 Pemasangan modul

```ts
// src/app.ts (potongan)
export function buildApp(config: ProductConfig) {
  const ctx = createContext(config);
  const app = express();
  app.use(platformMiddleware(ctx));          // requestId, log, sesi, csrf, errors

  app.post('/api/auth/login', loginRoute(ctx));  // selalu ada
  app.use('/api', authRequired);                 // kecuali /public dan /login
  app.use('/api/public', publicRouter(ctx));     // hanya jika qrSelfOrder

  for (const mod of orderByRequires([...CORE_MODULES, ...FEATURE_MODULES])) {
    if (!isEnabled(config, mod)) continue;       // modul mati: route tidak pernah ada
    ctx.registry.register(mod);
    if (mod.router) app.use('/api', mod.router(ctx));
    if (mod.onStart) mod.onStart(ctx);
  }
  app.get('/api/events', sseRoute(ctx));
  return app;
}
```

Karena route tidak pernah dipasang, permintaan ke fitur nonaktif jatuh ke handler 404 global dan menghasilkan amplop error standar. Tidak ada `if (config.features.tableManagement)` di dalam handler mana pun.

### 7.4 Tiga lapis penegakan

| Lapis | Penegakan | Contoh |
|---|---|---|
| Boot | Modul tidak dimuat, tabel tidak dipakai | `tables` mati → tidak ada query meja |
| HTTP | Route tidak terpasang; `featureGuard` sebagai jaring pengaman untuk route inti yang berperilaku berbeda per fitur | `POST /api/orders` menolak `channel: "DELIVERY"` bila kanal tidak dipilih → `400 CHANNEL_DISABLED` |
| UI | `GET /api/config` mengirim daftar fitur + layar; router hanya mendaftarkan layar aktif | Menu navigasi P1 tanpa "Denah meja" |

### 7.5 Policy, bukan percabangan

| Policy | Input | Perilaku |
|---|---|---|
| `ChannelPolicy` | `features.channels` | Validasi kanal pesanan; 400 bila kanal tidak aktif; field kanal wajib (`tableId`, `customerName`, `delivery`) ditegakkan di sini |
| `PaymentMethodPolicy` | `features.paymentMethods` | Validasi metode pembayaran; QRIS menampilkan `Outlet.qrisImage`, transfer menampilkan rekening dan mewajibkan `senderName` |
| `PaymentTimingPolicy` | `features.paymentTiming` | `PAY_FIRST`: `NEW → PREPARING` mensyaratkan lunas. `PAY_LATER`: transisi diizinkan, tetapi `COMPLETED` selalu mensyaratkan lunas. Pelanggaran → `409 ORDER_NOT_PAID` |
| `LanguagePolicy` | `features.language` | Memilih kamus server dan mengirim `locale` ke klien |

`COMPLETED ⇒ lunas` berlaku di **semua** produk; ia aturan universal, bukan variasi. Yang bervariasi hanya apakah dapur boleh mulai sebelum uang masuk.

---

## 8. Model data dan persistensi

### 8.1 Diagram entitas

```mermaid
erDiagram
    OUTLET ||--o{ STAFF : "mempekerjakan"
    CATEGORY ||--o{ MENU_ITEM : "mengelompokkan"
    MENU_ITEM ||--o{ OPTION_GROUP : "memiliki"
    OPTION_GROUP ||--o{ OPTION_CHOICE : "menawarkan"
    MENU_ITEM ||--o{ ORDER_ITEM : "dipesan sebagai"
    ORDER ||--|{ ORDER_ITEM : "terdiri dari"
    ORDER ||--o{ PAYMENT : "dilunasi lewat"
    DINING_TABLE |o--o{ ORDER : "menampung"
    ORDER ||--o| DELIVERY_INFO : "membawa"
    CUSTOMER |o--o{ ORDER : "memesan"
    CUSTOMER ||--o{ POINT_ENTRY : "memiliki"
    ORDER_ITEM }o--o{ OPTION_CHOICE : "memilih"
    STAFF ||--o{ SESSION : "punya"
```

Kelas tambahan di luar 13 kelas domain SRS, semuanya infrastruktur:

| Tabel | Alasan ada | Terlihat pengguna? |
|---|---|---|
| `Session` | Sesi 12 jam harus bisa dicabut (NFR-06) | Tidak |
| `OrderCodeCounter` | Nomor urut harian atomik (FR-ORD-02) | Tidak |
| `IdempotencyKey` | Retry offline tidak menggandakan pesanan (NFR-05) | Tidak |
| `OrderItemOption` | Menyimpan salinan nama dan `priceDelta` opsi terpilih pada saat pesan | Ya, di struk dan dapur |
| `AuditLog` | Jejak perubahan status/pembatalan; minimum untuk menelusuri selisih kas | Tidak |
| `Setting` | Nilai yang dapat diubah pemilik saat berjalan (nilai poin, potongan maksimum) | Tidak |

### 8.2 Pemetaan 13 kelas domain

| Kelas | Tabel | Kunci & indeks penting | Pemilik fitur |
|---|---|---|---|
| `Outlet` | `Outlet` | satu baris (`id = 1`) | Inti |
| `Staff` | `Staff` | `email` unik; `roles Role[]` | Inti |
| `MenuItem` | `MenuItem` | `categoryId?`, `soldOut`, indeks `(categoryId, name)` | Inti |
| `Category` | `Category` | `sortOrder` | Kategori Menu |
| `OptionGroup` | `OptionGroup` | `menuItemId`, `required`, `multiChoice` | Opsi Item |
| `OptionChoice` | `OptionChoice` | `optionGroupId`, `priceDelta` | Opsi Item |
| `Order` | `Order` | `code` unik per hari, `(status, createdAt)`, `(tableId, status)`, `origin` | Inti |
| `OrderItem` | `OrderItem` | `orderId`, `menuItemId`, `unitPrice` | Inti |
| `DiningTable` | `DiningTable` | `number` unik, `qrToken` unik, `seats` | Manajemen Meja |
| `DeliveryInfo` | `DeliveryInfo` | `orderId` unik (1:1) | Pesan Antar |
| `Payment` | `Payment` | `orderId`, `paidAt` | Inti |
| `Customer` | `Customer` | `phone` unik | Poin Loyalitas |
| `PointEntry` | `PointEntry` | `customerId`, `createdAt` | Poin Loyalitas |

Enumerasi Postgres: `Channel`, `OrderStatus`, `PaymentMethod`, `Role`, `OrderOrigin` — nilai kanal, status, metode, dan peran persis SRS §3.2; `OrderOrigin` (`STAFF`/`SELF_ORDER`) adalah tambahan yang dicatat di `API.md` §11 Q4.

### 8.3 Potongan skema kunci

```prisma
model Order {
  id           Int          @id @default(autoincrement())
  code         String       // "A-023"
  day          DateTime     @db.Date          // hari operasional, zona outlet
  channel      Channel
  origin       OrderOrigin  @default(STAFF)   // STAFF | SELF_ORDER (FR-QR-03)
  status       OrderStatus  @default(NEW)
  customerName String?
  cancelReason String?
  total        Int          // rupiah, dihitung server
  pointsRedeemed Int        @default(0)       // jumlah poin ditukar
  pointsDiscount Int        @default(0)       // rupiah, hasil pointsRedeemed × pointValue
  tableId      Int?
  customerId   Int?
  paidAt       DateTime?                      // diisi saat Σ payment.amount ≥ total
  completedAt  DateTime?
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt
  items        OrderItem[]
  payments     Payment[]
  delivery     DeliveryInfo?
  table        DiningTable? @relation(fields: [tableId], references: [id])

  @@unique([day, code])
  @@index([status, createdAt])
  @@index([tableId, status])
}

model OrderItem {
  id          Int     @id @default(autoincrement())
  orderId     Int
  menuItemId  Int
  quantity    Int
  unitPrice   Int     // snapshot: harga menu + priceDelta opsi
  note        String?
  options     OrderItemOption[]
}

model OrderCodeCounter {
  day     DateTime @id @db.Date
  lastSeq Int
}
```

Catatan desain:

- `unitPrice` adalah **salinan**, bukan relasi hitung. Mengubah harga menu tidak mengubah pesanan lama (aturan §3.3).
- `Order.total` disimpan karena struk dan laporan historis harus tetap sama walau aturan berubah. Nilainya tetap dihitung ulang saat seed/uji untuk memverifikasi.
- `pointsRedeemed` adalah jumlah poin, `pointsDiscount` adalah rupiah potongannya. Keduanya disimpan agar struk tidak berubah saat `pointValue` diubah kemudian.
- `origin` (`STAFF`/`SELF_ORDER`) tidak dapat diturunkan dari `channel`: pesanan `DINE_IN` bisa dibuat kasir maupun pelanggan lewat QR. Karena itu ia kolom tersendiri (D11, `API.md` Q4).
- `cashReceived` hanya relevan untuk `CASH`; untuk metode lain `null` (constraint aplikasi, bukan database, agar pesan error jelas).
- Field turunan **tidak disimpan**: `deliveryFee` (= `DeliveryInfo.fee` atau `0`), `paidAmount` (= Σ `Payment.amount`), `paid` (`paidAmount ≥ total`), `DiningTable.occupied`/`openOrders`, dan `Category.itemCount`. Semuanya dihitung saat dibaca agar tidak ada dua kebenaran.

### 8.4 Status meja bersifat turunan

Tidak ada kolom `DiningTable.status`. Meja dianggap **Terisi** bila ada pesanan dengan `tableId` itu dan `status NOT IN (COMPLETED, CANCELLED)`; selain itu **Kosong**.

```sql
-- dipakai denah meja dan uji FR-TBL-02
SELECT t.id, t.number, t.seats,
       EXISTS (SELECT 1 FROM "Order" o
               WHERE o."tableId" = t.id
                 AND o.status NOT IN ('COMPLETED','CANCELLED')) AS occupied
FROM "DiningTable" t ORDER BY t.number;
```

Keuntungan: pembatalan pesanan otomatis mengosongkan meja, tidak ada job pembersih, tidak ada kemungkinan meja "nyangkut terisi".

### 8.5 Kode pesanan harian

Format `A-023`: satu huruf, tanda hubung, tiga digit, kembali ke `001` setiap hari operasional.

```ts
// di dalam transaksi pembuatan pesanan
const day = startOfOutletDay(new Date(), config.outletTz); // DATE di zona outlet
const [{ lastSeq }] = await tx.$queryRaw<{ lastSeq: number }[]>`
  INSERT INTO "OrderCodeCounter" ("day", "lastSeq") VALUES (${day}, 1)
  ON CONFLICT ("day") DO UPDATE SET "lastSeq" = "OrderCodeCounter"."lastSeq" + 1
  RETURNING "lastSeq"`;
const code = `A-${String(lastSeq).padStart(3, '0')}`;
```

- Atomik karena `ON CONFLICT ... DO UPDATE` mengunci baris hari itu; dua kasir tidak mungkin mendapat nomor sama.
- `@@unique([day, code])` adalah jaring pengaman terakhir.
- Huruf `A` dipakai untuk semua kanal. SRS hanya memberi satu contoh (`A-023`) dan tidak menyatakan huruf menyandi kanal; memakai satu counter menjamin kode unik. Bila huruf per kanal diinginkan, counter harus per `(day, prefix)` — lihat Q1.
- Hari dihitung di zona outlet (`Asia/Jakarta`), bukan UTC, agar pesanan pukul 23.30 dan 00.10 tidak bertabrakan atau melompat hari (Q2).

### 8.6 Total, lunas, dan poin

**Total** (server, integer):

```
total = Σ(item.quantity × item.unitPrice) + delivery.fee − pointsDiscount
```

`pointsDiscount = min(redeemedPoints × pointValue, floor(subtotal × maxRedeemPercent / 100))`, dan `pointsDiscount` tidak pernah melebihi subtotal sehingga `total ≥ 0`.

**Lunas**: `Σ payment.amount ≥ order.total`. Tidak ada kolom `paid` yang bisa melenceng; bila perlu cepat, disimpan sebagai `paidAt` turunan yang diisi saat ambang terlampaui.

**Poin**:
- Perolehan `floor(total / rupiahPerPoint)` saat pesanan menjadi lunas, dihitung **satu kali**, bawaan 1 poin per Rp10.000 (FR-LOY-02).
- Penukaran 1 poin = Rp100, maksimum 50% dari subtotal (FR-LOY-03). Batas tukar: `floor(subtotal × maxRedeemPercent / 100 / pointValue)`.
- `PointEntry` adalah ledger append-only; `Customer.points` diperbarui dalam transaksi yang sama dengan entri, bukan dihitung ulang tiap baca. Alasan entri berpola `EARN:<code>`, `REDEEM:<code>`, `REVERSAL:<code>`, `ADJUST:<alasan>`.
- Invarian `Customer.points = Σ PointEntry.points` diperiksa oleh uji integritas dan skrip `npm run check:points`.

Nilai `rupiahPerPoint`, `pointValue`, dan `maxRedeemPercent` disimpan di `Setting` agar pemilik dapat mengubahnya saat berjalan, dengan nilai awal dari konfigurasi produk. Nilainya dikirim ke klien sebagai `loyalty` pada `GET /api/config` dan diubah lewat `PATCH /api/settings/loyalty`; perubahan hanya berlaku untuk pesanan berikutnya.

### 8.7 Migrasi dan data awal

- Satu folder `prisma/migrations` untuk seluruh image. Tabel fitur opsional **selalu ada** di semua produk walau tidak dipakai (keputusan ADR-3).
- `prisma migrate deploy` dijalankan saat rilis, sebelum container baru menerima lalu lintas.
- Seed idempoten: satu `Outlet`, akun pemilik awal dari env, dan (opsional) contoh menu 10 item untuk demo.
- Isolasi data antar outlet dicapai lewat database terpisah per instalasi, bukan `outletId`.

---

## 9. API, autentikasi, dan otorisasi

### 9.1 Konvensi

| Aspek | Aturan |
|---|---|
| Basis path | `/api` (kecuali aset statis) |
| Format | JSON; uang integer rupiah; tanggal ISO-8601 UTC, hari operasional dihitung di zona outlet |
| Error | `{ "error": "ORDER_NOT_PAID", "message": "Order belum dibayar" }`; status 400/401/403/404/409 |
| Sukses | 200/201/204; tidak ada envelope pembungkus tambahan |
| Paginasi | `?limit=&cursor=` untuk daftar pesanan; bawaan 50, maksimum 200 |
| Validasi | zod di batas HTTP; pesan pertama dipetakan ke `VALIDATION_ERROR` |
| Idempoten | `Idempotency-Key` wajib untuk `POST /api/orders` |
| Versi | Tidak ada versi URL; satu klien, satu server, dirilis bersama |

Kode error yang dipakai lintas modul: `VALIDATION_ERROR`, `UNAUTHENTICATED`, `SESSION_EXPIRED`, `INVALID_CREDENTIALS`, `FORBIDDEN`, `NOT_FOUND`, `FEATURE_DISABLED` (dipetakan ke 404), `CHANNEL_DISABLED`, `PAYMENT_METHOD_DISABLED`, `ORDER_NOT_PAID`, `ORDER_STATUS_INVALID`, `ORDER_LOCKED`, `TABLE_REQUIRED`, `TABLE_IN_USE`, `MENU_ITEM_UNAVAILABLE`, `INVALID_QR_TOKEN`, `INSUFFICIENT_POINTS`, `POINTS_EXCEED_LIMIT`, `CONFLICT`. Katalog lengkap beserta status HTTP dan pesan ada di `docs/API.md` §5.

### 9.2 Autentikasi

```mermaid
sequenceDiagram
    participant U as Browser staf
    participant A as API
    participant DB as Postgres
    U->>A: POST /api/auth/login {email, password}
    A->>DB: SELECT staff WHERE email, active
    A->>A: argon2.verify(hash, password)
    alt valid
        A->>DB: INSERT Session(id, staffId, expiresAt = now+12h)
        A-->>U: 200 + Set-Cookie: sid=<opaque>; HttpOnly; Secure; SameSite=Lax
    else gagal
        A-->>U: 401 INVALID_CREDENTIALS (tanpa membedakan email/password)
    end
    U->>A: GET /api/orders (Cookie: sid)
    A->>DB: SELECT sesi + staff, cek expiresAt dan active
    A-->>U: 200
```

- Token sesi 256-bit acak, disimpan sebagai hash SHA-256 di `Session`, sehingga bocornya database tidak langsung memberi sesi.
- Masa berlaku absolut 12 jam (NFR-06). Tidak ada perpanjangan otomatis; staf login ulang.
- Logout menghapus baris sesi. Menonaktifkan staf (`active = false`) langsung memutus semua sesinya; login dengan akun nonaktif ditolak `403 STAFF_INACTIVE`.
- CSRF: cookie `SameSite=Lax` + token ganda untuk permintaan non-GET (`X-CSRF-Token` dicocokkan dengan cookie `csrf`). Endpoint publik QR tidak memakai cookie, jadi tidak terkena CSRF.
- Pembatasan laju: 10 percobaan login per 15 menit per IP+email; 30 pembuatan pesanan per menit per token meja; 600 permintaan per menit per staf pada endpoint lain.

### 9.3 Otorisasi berlapis

Urutan middleware untuk setiap route:

```
requestId → log → body parser → sesi → csrf (non-GET) → rbac(role) → featureGuard(fitur) → validasi → handler
```

`rbac` memeriksa peran; `featureGuard` memeriksa fitur. Peran yang tidak berhak mendapat **403**; fitur yang tidak aktif mendapat **404** — perbedaan ini disengaja agar produk tidak membocorkan fitur yang tidak dibeli. Karena urutannya tetap, peran yang salah menang atas fitur yang mati, dan keduanya menang atas kesalahan validasi.

### 9.4 Matriks endpoint

Bentuk lengkap setiap kontrak ada di `docs/API.md` §7; tabel ini ringkas menurut peran dan fitur. Baris bertanda *(perluasan)* tidak tercantum di SRS §7.2 tetapi dituntut oleh FR; alasannya di `API.md` §1.3. Bila keduanya berbeda, `API.md` yang berlaku untuk bentuk kontrak.

| # | Metode & path | Peran | Fitur | Catatan implementasi |
|---|---|---|---|---|
| 1 | `POST /api/auth/login` | Publik | Inti | Tanpa sesi; `INVALID_CREDENTIALS` / `STAFF_INACTIVE` |
| 2 | `POST /api/auth/logout` *(perluasan)* | Semua staf | Inti | Hapus baris sesi, kosongkan cookie |
| 3 | `GET /api/auth/me` *(perluasan)* | Semua staf | Inti | Identitas, peran, sisa masa sesi |
| 4 | `GET /api/config` | Semua staf | Inti | `{ product, timezone, locale, features, loyalty, outlet, screens }` |
| 5 | `GET /api/menu-items` | Semua staf | Inti | Termasuk item habis; `includeDeleted` hanya OWNER |
| 6 | `POST /api/menu-items` | OWNER | Inti | |
| 7 | `PATCH /api/menu-items/{id}` | OWNER; CASHIER hanya `soldOut` | Inti | Body CASHIER dibatasi ke `{soldOut}` |
| 8 | `DELETE /api/menu-items/{id}` | OWNER | Inti | Soft delete; `409 MENU_ITEM_IN_USE` bila dipakai pesanan terbuka |
| 9 | `GET /api/categories` | OWNER | Kategori Menu | Urut `sortOrder`, `itemCount` turunan |
| 10 | `POST /api/categories` | OWNER | Kategori Menu | |
| 11 | `PATCH /api/categories/{id}` *(perluasan)* | OWNER | Kategori Menu | `name`, `sortOrder` |
| 12 | `DELETE /api/categories/{id}` *(perluasan)* | OWNER | Kategori Menu | `409 CATEGORY_IN_USE` |
| 13 | `GET /api/menu-items/{id}/option-groups` | OWNER | Opsi Item | |
| 14 | `POST /api/menu-items/{id}/option-groups` | OWNER | Opsi Item | |
| 15 | `PATCH /api/option-groups/{id}` *(perluasan)* | OWNER | Opsi Item | `choices` menggantikan daftar |
| 16 | `DELETE /api/option-groups/{id}` *(perluasan)* | OWNER | Opsi Item | |
| 17 | `GET /api/orders` | CASHIER, KITCHEN (status terbatas), OWNER | Inti | `?paid=false` untuk daftar belum bayar; Q3 |
| 18 | `POST /api/orders` | CASHIER | Inti | Wajib `Idempotency-Key` |
| 19 | `GET /api/orders/{id}` *(perluasan)* | CASHIER, KITCHEN, OWNER | Inti | Detail untuk layar pembayaran dan struk |
| 20 | `PATCH /api/orders/{id}` | CASHIER | Inti | Hanya `NEW` dan `paidAmount = 0` |
| 21 | `POST /api/orders/{id}/status` | CASHIER; KITCHEN hanya `PREPARING → READY` | Inti | Policy waktu bayar di sini |
| 22 | `POST /api/orders/{id}/payments` | CASHIER | Inti | Metode divalidasi policy |
| 23 | `POST /api/orders/{id}/loyalty` *(perluasan)* | CASHIER | Poin Loyalitas | Pasang pelanggan dan tukar poin sebelum uang diterima |
| 24 | `GET /api/tables` | CASHIER, OWNER | Manajemen Meja | Respons memuat `occupied` turunan |
| 25 | `POST /api/tables` | OWNER | Manajemen Meja | `qrToken` dibuat server |
| 26 | `PATCH /api/tables/{id}` *(perluasan)* | OWNER | Manajemen Meja | |
| 27 | `DELETE /api/tables/{id}` *(perluasan)* | OWNER | Manajemen Meja | `409 TABLE_IN_USE` |
| 28 | `POST /api/tables/{id}/qr-token/rotate` *(perluasan)* | OWNER | Pesan Mandiri QR | Token lama langsung tidak berlaku |
| 29 | `GET /api/public/tables/{token}/menu` | Publik | Pesan Mandiri QR | Tanpa sesi, terikat token |
| 30 | `POST /api/public/tables/{token}/orders` | Publik | Pesan Mandiri QR | `tableId` diambil dari token, bukan body |
| 31 | `GET /api/customers?phone=` | CASHIER | Poin Loyalitas | `404 CUSTOMER_NOT_FOUND` bila nomor belum ada |
| 32 | `GET /api/reports/sales?from=&to=` | OWNER | Inti | |
| 33 | `GET /api/reports/orders.csv?from=&to=` | OWNER | Ekspor CSV | `text/csv`, satu baris per item |
| 34 | `GET /api/users` | OWNER | Inti | |
| 35 | `POST /api/users` | OWNER | Inti | |
| 36 | `PATCH /api/users/{id}` *(perluasan)* | OWNER | Inti | `409 LAST_OWNER_REQUIRED` |
| 37 | `PATCH /api/outlet` *(perluasan)* | OWNER | Inti | Nama, alamat, `qrisImage`, rekening |
| 38 | `PATCH /api/settings/loyalty` *(perluasan)* | OWNER | Poin Loyalitas | `rupiahPerPoint`, `pointValue`, `maxRedeemPercent` |
| 39 | `GET /api/events` | Semua staf | Inti | SSE, `Last-Event-ID` |

### 9.5 Kontrak yang menjaga uang

- `POST /api/orders` **tidak menerima** `total`, `unitPrice`, atau `code`. Klien mengirim `menuItemId`, `quantity`, `optionChoiceIds`, `note`; server menyalin harga dan menghitung total.
- `POST /api/orders/{id}/payments` menerima `method`, `amount`, `cashReceived` (wajib untuk `CASH`), dan `senderName` (wajib untuk `BANK_TRANSFER`). `amount` adalah jumlah yang **dialokasikan** ke pesanan; kembalian dihitung server: `cashReceived − amount` dengan validasi `cashReceived ≥ amount`.
- Pembayaran melebihi sisa tagihan ditolak `400 PAYMENT_AMOUNT_INVALID` (kecuali tunai, di mana kelebihan menjadi kembalian). `cashReceived < amount` → `400 CASH_RECEIVED_INSUFFICIENT`.
- Loyalitas **tidak** dikirim lewat body pembayaran. Pemasangan pelanggan dan penukaran poin memakai `POST /api/orders/{id}/loyalty`, sehingga `total` sudah final sebelum uang diterima.
- Menandai `COMPLETED` sebelum lunas → `409 ORDER_NOT_PAID`; pada produk Bayar di Awal, `PREPARING` juga.

### 9.6 Idempotensi dan ketahanan koneksi (NFR-05)

Klien membuat `Idempotency-Key` (UUID v4) saat **draf pesanan dibuat**, bukan saat tombol kirim ditekan. Bila koneksi putus setelah server menyimpan tetapi sebelum respons tiba, percobaan ulang membawa kunci yang sama:

1. Server mencari `IdempotencyKey(key)`; bila ada dan hash body sama → kembalikan respons tersimpan (`201`, `Idempotent-Replay: true`).
2. Bila ada tetapi hash body berbeda → `409 CONFLICT`.
3. Bila belum ada → proses, simpan respons + hash, kedaluwarsa 24 jam (job pembersih harian).

Batas yang disadari: hanya pembuatan pesanan yang idempoten penuh. Perubahan status dan pembayaran mengandalkan tombol yang dinonaktifkan saat mengirim + pesan galat yang dapat dicoba ulang.

---

## 10. Pembaruan langsung (SSE)

```mermaid
sequenceDiagram
    participant C as Kasir (browser)
    participant K as Dapur (browser)
    participant A as API
    participant B as Event bus
    C->>A: GET /api/events (Last-Event-ID: 41)
    A->>B: subscribe
    A-->>C: retry: 3000 / id: 42 ...
    K->>A: GET /api/events (Last-Event-ID: 40)
    A-->>K: replay 41, lalu aliran langsung
    Note over A: POST /api/orders berhasil
    A->>B: emit order.created {id, code, status, channel, tableNumber}
    B-->>C: event order.created
    B-->>K: event order.created
    C->>C: TanStack Query invalidate ['orders']
```

| Aspek | Keputusan |
|---|---|
| Kanal | `GET /api/events`, `Content-Type: text/event-stream`, autentikasi cookie sesi |
| Nomor event | Penghitung monoton per proses; `id:` di setiap pesan |
| Replay | Buffer 200 event terakhir; klien mengirim `Last-Event-ID`, server mengirim ulang yang terlewat |
| Jenis event | `order.created`, `order.updated`, `order.status_changed`, `payment.recorded`, `table.changed`, `heartbeat` |
| Isi event | Ringkas (id, status, kode) — klien mengambil data lengkap lewat REST agar tidak ada duplikasi kebenaran |
| Heartbeat | Event `heartbeat` dengan `{ at }` setiap 20 detik tanpa event lain, untuk melewati idle timeout proxy |
| Reconnect | `retry: 3000`; backoff eksponensial di klien sampai 30 detik |
| Replay gagal | Bila `Last-Event-ID` lebih tua dari buffer, server mengirim event `resync` (`{ reason: "buffer_overrun" }`) dan klien wajib memuat ulang lewat REST |
| Keterlambatan target | < 1 detik dalam kondisi normal; NFR-02 memberi ruang 5 detik |
| Jaminan | *At-least-once*, tanpa urutan global yang ketat; klien idempoten (invalidasi cache) |

**Batas skalabilitas**: bus dan buffer ada di memori satu proses. Bila API diperbanyak menjadi > 1 instans, siaran harus lewat `LISTEN/NOTIFY` PostgreSQL atau Redis pub/sub (lihat Q4). Untuk 1 instans per outlet, desain ini memenuhi NFR-02 dengan kompleksitas minimum.

Proxy: respons SSE wajib `X-Accel-Buffering: no` dan `Cache-Control: no-cache, no-transform`; jangan mengompres aliran.

---

## 11. Arsitektur frontend

### 11.1 Struktur

```
web/src/
├─ app/           # bootstrap, provider (QueryClient, i18n), layout, error boundary
├─ router/        # daftar rute + gating dari /api/config
├─ screens/       # 9 layar staf + 1 layar publik
├─ features/      # komponen per fitur: tables/, kitchen/, loyalty/, options/
├─ lib/           # apiClient, sse, idempotency, draftStore, format (rupiah, tanggal)
├─ i18n/          # id.json, en.json (kunci per namespace modul)
└─ components/    # tombol, dialog, tabel, badge status — tanpa logika bisnis
```

### 11.2 Gating layar

```ts
const routes = [
  { path: '/login', public: true, element: <Login /> },
  { path: '/orders', roles: ['CASHIER'], element: <OrderBoard /> },
  { path: '/orders/new', roles: ['CASHIER'], element: <OrderEditor /> },
  { path: '/orders/:id/edit', roles: ['CASHIER'], element: <OrderEditor /> },
  { path: '/orders/:id/payment', roles: ['CASHIER'], element: <Payment /> },
  { path: '/menu', roles: ['OWNER'], element: <MenuSettings /> },
  { path: '/staff', roles: ['OWNER'], element: <OutletSettings /> },
  { path: '/reports', roles: ['OWNER'], element: <Reports /> },
  { path: '/tables', roles: ['CASHIER', 'OWNER'], feature: 'tableManagement', element: <TableMap /> },
  { path: '/kitchen', roles: ['KITCHEN', 'OWNER', 'CASHIER'], feature: 'kitchenDisplay', element: <KitchenBoard /> },
  { path: '/t/:token', public: true, feature: 'qrSelfOrder', element: <PublicMenu /> },
];
```

Layar tidak punya penanda fitur kecuali fitur opsional yang memilikinya. Layar Pembayaran dan Pengaturan menu selalu ada karena keduanya bagian inti; panel loyalitas di dalamnya baru dirender bila `features.loyaltyPoints` bernilai `true`.

Router membangun tabel rute hanya dari entri yang fiturnya aktif menurut `/api/config`. Rute nonaktif tidak terdaftar, sehingga URL langsung menghasilkan halaman 404 di klien — konsisten dengan API.

### 11.3 Keadaan dan data

| Jenis keadaan | Alat | Catatan |
|---|---|---|
| Data server | TanStack Query | Kunci: `['orders', filter]`, `['menu']`, `['tables']`, `['report', from, to]` |
| Pembaruan langsung | EventSource → `invalidateQueries` | Satu koneksi SSE per tab |
| Keadaan UI lokal | `useState`/`useReducer` | Keranjang pesanan, filter |
| Draf pesanan | IndexedDB (`idb`) | Bertahan saat refresh dan koneksi putus |
| Sesi | Cookie (tidak terlihat JS) | `GET /api/config` dipakai untuk memulihkan konteks |
| Bahasa | i18next | `locale` dari `/api/config`, deteksi tidak diperlukan |

Alur draf: setiap perubahan keranjang ditulis ke IndexedDB (debounce 300 ms) bersama `idempotencyKey`. Saat koneksi kembali, layar menampilkan "Mengirim pesanan…" dan mengirim ulang dengan kunci yang sama. Pengguna dapat membatalkan draf; draf kedaluwarsa 12 jam.

### 11.4 Responsif dan aksesibilitas

- Mobile-first: satu kolom di 360 px, dua kolom ≥ 768 px, grid menu ≥ 1024 px. Tidak ada `min-width` tetap yang memaksa gulir horizontal (NFR-04).
- Target sentuh ≥ 44×44 px; tombol utama (Kirim, Bayar, Disiapkan) di bagian bawah layar pada ponsel.
- Status tidak dibedakan hanya dengan warna: badge memuat teks (`Baru`, `Disiapkan`, `Siap`).
- Fokus terlihat, dialog memerangkap fokus, `aria-live="polite"` untuk notifikasi pesanan baru.
- Halaman publik memakai font dan tombol besar, tanpa navigasi staf.

### 11.5 Format tampilan

- Uang: `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })` → `Rp37.000`.
- Tanggal/jam: `Intl.DateTimeFormat('id-ID', { timeZone: outletTz })`.
- Bahasa Inggris: format `en-GB` dengan mata uang tetap IDR.

---

## 12. Deployment dan operasi

### 12.1 Artefak

Satu image Docker berisi API + aset SPA. Produk ditentukan oleh file konfigurasi yang di-mount, bukan oleh image berbeda. Ini menjaga NFR-11 ("satu konfigurasi produk per lingkungan") tanpa membangun tiga image.

```dockerfile
# ringkas
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build            # tsc server + vite build web + prisma generate

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/package.json ./
USER node
EXPOSE 8080
CMD ["node", "dist/server/main.js"]
```

### 12.2 Variabel lingkungan

| Variabel | Wajib | Contoh | Catatan |
|---|---|---|---|
| `DATABASE_URL` | Ya | `postgres://…/warungku` | Rahasia, dari secret manager |
| `PRODUCT_CONFIG_PATH` | Ya | `/config/kafe-dinein.json` | Read-only |
| `SESSION_SECRET` | Ya | 32 byte acak | Untuk hash token & cookie CSRF |
| `OUTLET_TZ` | Tidak | `Asia/Jakarta` | Bawaan; boleh ditimpa konfigurasi |
| `PORT` | Tidak | `8080` | Bawaan 8080 |
| `LOG_LEVEL` | Tidak | `info` | `debug` untuk lokal |

Startup: validasi env → muat konfigurasi → validasi C1–C4 → koneksi DB → `listen`. Kegagalan pada langkah mana pun = keluar dengan pesan spesifik.

### 12.3 Topologi per produk

```mermaid
flowchart LR
    subgraph GH["GitHub"]
        MAIN["main"] --> CI["CI: lint, typecheck,<br/>unit, api, e2e matrix P1–P3"]
        CI --> DEP["Deploy (setelah lulus)"]
    end
    DEP --> R1["Instans P1<br/>warung-basic"]
    DEP --> R2["Instans P2<br/>kafe-dinein"]
    DEP --> R3["Instans P3<br/>cloud-kitchen"]
    R1 --> DB1[("PG P1")]
    R2 --> DB2[("PG P2")]
    R3 --> DB3[("PG P3")]
```

- Tiga lingkungan staging, masing-masing dengan konfigurasi produknya sendiri, agar matriks fitur benar-benar dieksekusi.
- Satu lingkungan produksi per outlet yang benar-benar dipakai; untuk tutorial, staging sudah cukup.
- `prisma migrate deploy` sebagai langkah rilis sebelum trafik dialihkan.
- Rollback: image sebelumnya + migrasi yang kompatibel mundur (tambah kolom boleh, hapus kolom ditunda satu rilis).

### 12.4 Operasi

| Kebutuhan | Implementasi |
|---|---|
| Kesehatan | `GET /healthz` (proses hidup), `GET /readyz` (DB + konfigurasi valid) |
| Log | JSON pino ke stdout: `requestId`, `method`, `path`, `status`, `durationMs`, `staffId` |
| Audit | `AuditLog` untuk login gagal, pembatalan pesanan, perubahan status, perubahan pengaturan |
| Backup | Backup harian terkelola + uji restore sekali per iterasi |
| Pemantauan | Peringatan: 5xx > 1% selama 5 menit, p95 > 1 detik, DB koneksi > 80% |
| Lokal | `docker compose up` → API + Postgres + seed + konfigurasi P1 |

---

## 13. Strategi pengujian

### 13.1 Piramida

| Lapis | Alat | Cakupan | Contoh |
|---|---|---|---|
| Unit domain | Vitest | Total, kembalian, poin, transisi status, aturan C1–C4, okupansi meja | `total = Σ(qty×unitPrice) + fee − diskon` |
| Unit platform | Vitest | Loader konfigurasi, registry, idempotency, guard fitur | Konfigurasi P2 tanpa `tableManagement` → C1 gagal |
| API | Vitest + Supertest | Setiap endpoint: 200/201, 400, 401, 403, 404, 409 | `POST /api/orders` tanpa sesi → 401 |
| E2E | Playwright | Alur Gherkin SRS §5.11 pada tiga konfigurasi | Bayar tunai Rp50.000 untuk total Rp37.000 → kembalian Rp13.000 |
| Beban | k6 (ringan) | 300 pesanan/hari, p95 < 1 detik | Skrip seed + 20 pesanan/menit |

### 13.2 Matriks konfigurasi di CI

```yaml
strategy:
  matrix:
    product: [warung-basic, kafe-dinein, cloud-kitchen]
```

Untuk setiap produk:

1. `docker compose up` dengan `PRODUCT_CONFIG_PATH=config/products/<produk>.json`.
2. Jalankan uji API yang relevan dengan fitur aktif.
3. Jalankan Playwright dengan tag fitur; uji untuk fitur nonaktif **dilewati secara eksplisit**, bukan gagal.
4. Jalankan satu uji negatif: endpoint fitur nonaktif harus `404`, bukan `403`.

Tambahan di luar matriks: satu suite yang memuat konfigurasi **tidak valid** dan memastikan proses keluar dengan pesan aturan yang tepat (FR-CFG-01), serta suite "minimal" untuk P1 sebagai produk terkecil.

### 13.3 Ambang dan gerbang

- Cakupan baris `src/domain` dan `src/modules/**/service.ts` ≥ 70% (NFR-10).
- Setiap FR berprioritas Must memiliki minimal satu uji yang menyebut ID-nya di judul: `it('FR-PAY-02: kembalian tunai', ...)`.
- CI gagal bila ada uji yang menyentuh endpoint tanpa pemeriksaan peran.
- Uji migrasi: `prisma migrate deploy` pada database kosong + seed, lalu jalankan suite API.

### 13.4 Peta uji terhadap NFR

| NFR | Uji otomatis | Uji manual |
|---|---|---|
| NFR-01 | k6, ambang p95 | — |
| NFR-02 | Playwright dua konteks browser, ukur waktu event | Demo |
| NFR-03 | — | Uji kegunaan 3 mahasiswa |
| NFR-04 | Playwright viewport 360×640 dan 1280×800, cek `scrollWidth` | — |
| NFR-05 | Playwright `context.setOffline(true)` selama 30 detik, lalu pulihkan | — |
| NFR-06 | Uji API: sesi kedaluwarsa 12 jam, cookie flags | Tinjauan kode |
| NFR-07 | Uji API: token meja A tidak bisa membaca/mengubah pesanan meja B | — |
| NFR-08 | Uji properti total dengan angka acak; tidak ada `number` pecahan | — |
| NFR-09 | Uji registry: modul nonaktif tidak memasang route | Tinjauan kode |
| NFR-10 | Laporan cakupan di CI | — |
| NFR-11 | Pipeline staging hijau untuk tiga produk | Deploy demo |
| NFR-12 | Uji lint khusus: tidak ada literal teks UI di `screens/` | Tinjauan kode |

---

## 14. Lampiran

### 14.1 Struktur direktori usulan

```
warungku/
├─ docs/
│  ├─ SRS.pdf
│  ├─ ARCHITECTURE.md
│  ├─ API.md
│  └─ PLANNING.md
├─ config/
│  └─ products/
│     ├─ warung-basic.json
│     ├─ kafe-dinein.json
│     └─ cloud-kitchen.json
├─ server/
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  ├─ migrations/
│  │  └─ seed.ts
│  ├─ src/
│  │  ├─ main.ts                 # validasi env + config, lalu listen
│  │  ├─ app.ts                  # rakit middleware + registri modul
│  │  ├─ platform/
│  │  │  ├─ config/{schema,loader,rules,types}.ts
│  │  │  ├─ registry/{types,registry}.ts
│  │  │  ├─ http/{errors,rbac,featureGuard,validate,idempotency,pagination}.ts
│  │  │  ├─ auth/{password,session,csrf}.ts
│  │  │  ├─ events/{bus,sse}.ts
│  │  │  ├─ i18n/{id,en}.ts
│  │  │  └─ observability/{logger,requestId,health}.ts
│  │  ├─ domain/
│  │  │  ├─ order/{totals,code,status,timing}.ts
│  │  │  ├─ payment/{paid,change}.ts
│  │  │  ├─ loyalty/{earn,redeem}.ts
│  │  │  └─ table/occupancy.ts
│  │  └─ modules/
│  │     ├─ core/{menu,orders,payments,reports,users,config}/
│  │     └─ features/{categories,item-options,tables,qr-self-order,kitchen-display,loyalty,csv-export}/
│  └─ tests/{unit,api,e2e,load}/
├─ web/
│  ├─ src/{app,router,screens,features,lib,i18n,components}/
│  └─ tests/e2e/
├─ shared/                       # tipe kontrak API, tipe config, kunci i18n
├─ Dockerfile
├─ docker-compose.yml
├─ package.json                  # npm workspaces: server, web, shared
└─ .github/workflows/{ci.yml,deploy.yml}
```

### 14.2 ADR

#### ADR-1 — SSE, bukan WebSocket

**Konteks.** NFR-02 menuntut perubahan status terlihat ≤ 5 detik. Semua pembaruan bersifat satu arah (server → klien); klien jarang mengirim pesan asinkron.

**Keputusan.** `GET /api/events` dengan `text/event-stream`, buffer 200 event untuk replay `Last-Event-ID`.

**Konsekuensi.** Positif: memakai HTTP dan cookie yang sudah ada, reconnect otomatis di `EventSource`, mudah di-debug dengan `curl -N`. Negatif: tidak ada kanal klien → server; bila nanti butuh kolaborasi dua arah atau *presence*, harus pindah ke WebSocket.

#### ADR-2 — Cookie sesi opak, bukan JWT

**Konteks.** NFR-06 mewajibkan sesi berakhir setelah 12 jam dan pencabutan saat staf dinonaktifkan.

**Keputusan.** Token acak 256-bit di cookie `HttpOnly`, hash-nya di tabel `Session`, TTL absolut 12 jam.

**Konsekuensi.** Positif: pencabutan seketika, tidak ada token di `localStorage` (aman dari XSS), ukuran kecil. Negatif: setiap permintaan menyentuh database (murah pada skala ini) dan butuh perlindungan CSRF (diselesaikan dengan `SameSite=Lax` + token ganda). JWT ditolak karena pencabutan memerlukan *denylist* yang sama-sama menyentuh database.

#### ADR-3 — Tabel fitur opsional selalu dimigrasi

**Konteks.** Prisma memigrasikan satu skema untuk satu image, sedangkan fitur dipilih per konfigurasi.

**Keputusan.** Semua tabel, termasuk milik fitur opsional, ada di setiap produk. Yang bergantung pada konfigurasi adalah **route dan akses**, bukan keberadaan tabel.

**Konsekuensi.** Positif: satu jalur migrasi, tidak ada skema berbeda yang menyimpang, rollback mudah, uji matriks memakai database yang identik. Negatif: produk P1 memiliki tabel kosong yang tidak terpakai (biaya ruang dapat diabaikan; jumlah tabel kecil). Ini juga mempertegas bahwa variabilitas diwujudkan di kode dan konfigurasi, bukan di DDL.

#### ADR-4 — Status meja diturunkan, bukan disimpan

**Konteks.** FR-TBL-02 mendefinisikan meja terisi sebagai "masih punya pesanan yang belum Selesai atau Dibatalkan".

**Keputusan.** Tidak ada kolom status; status dihitung dari pesanan terbuka pada saat dibaca, dengan indeks `Order(tableId, status)`.

**Konsekuensi.** Positif: satu sumber kebenaran, pembatalan otomatis mengosongkan meja, tidak ada job sinkronisasi. Negatif: query denah sedikit lebih berat (tetap < 1 detik untuk 30 meja); bila kelak butuh status manual (mis. "dipesan"), perlu tabel terpisah, bukan kolom boolean.

#### ADR-5 — Idempotency key untuk pembuatan pesanan

**Konteks.** NFR-05 menjanjikan pesanan terkirim saat koneksi kembali; pengiriman ulang berisiko menggandakan pesanan dan pembayaran.

**Keputusan.** `Idempotency-Key` dibuat bersama draf, disimpan 24 jam bersama hash body dan respons.

**Konsekuensi.** Positif: retry aman, kasir tidak perlu memeriksa papan untuk pesanan ganda. Negatif: satu tabel tambahan, kebutuhan job pembersih, dan klien wajib menyimpan kunci bersama draf.

### 14.3 Matriks keterlacakan

| Modul | Fitur | Kebutuhan | Kelas domain | Endpoint |
|---|---|---|---|---|
| `core/menu` | Inti (Menu) | FR-MENU-01, 02 | `MenuItem` | `/api/menu-items` |
| `core/orders` | Inti (Pemesanan) | FR-ORD-01…04, 06 | `Order`, `OrderItem` | `/api/orders`, `/api/events` |
| `core/payments` | Inti (Pembayaran) | FR-PAY-01, 02, 07 | `Payment` | `/api/orders/{id}/payments` |
| `core/reports` | Inti (Pelaporan) | FR-REP-01, 02 | `Order`, `Payment` | `/api/reports/sales` |
| `core/users` | Inti (Pengguna) | FR-USR-01, 02 | `Staff`, `Outlet` | `/api/users`, `/api/outlet`, `/api/auth/*` |
| `core/config` | Inti (Konfigurasi) | FR-CFG-01, 02, 03 | — | `/api/config` |
| `features/categories` | Kategori Menu | FR-MENU-03 | `Category` | `/api/categories` |
| `features/item-options` | Opsi Item | FR-MENU-04 | `OptionGroup`, `OptionChoice` | `/api/menu-items/{id}/option-groups`, `/api/option-groups/{id}` |
| kanal `DINE_IN` | Makan di Tempat | FR-ORD-05 | `Order.tableId` | `/api/orders` |
| kanal `TAKEAWAY` | Bawa Pulang | FR-ORD-06 | `Order.customerName` | `/api/orders` |
| kanal `DELIVERY` | Pesan Antar | FR-ORD-07 | `DeliveryInfo` | `/api/orders` |
| `features/tables` | Manajemen Meja | FR-TBL-01, 02 | `DiningTable` | `/api/tables` |
| `features/qr-self-order` | Pesan Mandiri QR | FR-QR-01…03 | `DiningTable.qrToken` | `/api/public/tables/{token}/*`, `/api/tables/{id}/qr-token/rotate` |
| `features/kitchen-display` | Layar Dapur | FR-KDS-01, 02 | `Order` | `/api/events`, `/api/orders/{id}/status` |
| metode `CASH` | Tunai | FR-PAY-02 | `Payment.cashReceived` | `/api/orders/{id}/payments` |
| metode `QRIS` | QRIS | FR-PAY-03 | `Outlet.qrisImage` | `/api/orders/{id}/payments` |
| metode `BANK_TRANSFER` | Transfer Bank | FR-PAY-04 | `Payment.senderName` | `/api/orders/{id}/payments` |
| `PaymentTimingPolicy` | Bayar di Awal | FR-PAY-05 | aturan `Order.status` | `/api/orders/{id}/status` |
| `PaymentTimingPolicy` | Bayar di Akhir | FR-PAY-06 | aturan `Order.status` | `/api/orders/{id}/status` |
| `features/loyalty` | Poin Loyalitas | FR-LOY-01…03 | `Customer`, `PointEntry` | `/api/customers`, `/api/orders/{id}/loyalty`, `/api/settings/loyalty` |
| `features/csv-export` | Ekspor CSV | FR-REP-03 | `Order`, `OrderItem` | `/api/reports/orders.csv` |
| `i18n` | Bahasa id/en | FR-CFG-03 | — | (tidak ada endpoint; dari `/api/config`) |

### 14.4 Rencana implementasi arsitektur per iterasi

Mengikuti SRS §9.3, dengan penanda komponen arsitektur yang disentuh:

| Iterasi | Hasil arsitektur |
|---|---|
| 1 | Kerangka `platform/` (config loader + rules + registry), skema Prisma inti, CI, Docker, `/healthz` |
| 2 | `core/menu`, `core/users`, auth + RBAC, halaman login dan menu |
| 3 | `core/orders`, domain total/kode/status, SSE hub, papan pesanan |
| 4 | `core/payments`, `PaymentTimingPolicy` (Bayar di Awal), `core/reports`, **rilis P1** |
| 5 | Kanal `DINE_IN`/`DELIVERY`, `features/tables`, Kebijakan Bayar di Akhir, validasi C1/C3/C4 |
| 6 | `features/kitchen-display`, `features/qr-self-order`, validasi C2, **rilis P2** |
| 7 | `features/categories`, `features/item-options`, metode QRIS/transfer, `features/loyalty`, `features/csv-export`, i18n Inggris, **rilis P3** |
| 8 | Matriks uji tiga konfigurasi, uji beban, perbaikan, demo |

Rincian pekerjaan, kriteria keluar, dan urutan pemangkasan ada di `docs/PLANNING.md`. Endpoint perluasan (`API.md` §1.3) tidak menambah iterasi; masing-masing menempel pada iterasi modulnya:

| Iterasi | Endpoint perluasan yang ikut |
|---|---|
| 1–2 | `POST /auth/logout`, `GET /auth/me`, `PATCH /outlet` (nama, alamat) |
| 3 | `GET /orders/{id}` |
| 5 | `PATCH`/`DELETE /tables/{id}` |
| 6 | `POST /tables/{id}/qr-token/rotate` |
| 7 | `PATCH`/`DELETE /categories/{id}`, `PATCH`/`DELETE /option-groups/{id}`, `PATCH /users/{id}`, `POST /orders/{id}/loyalty`, `PATCH /settings/loyalty`, `PATCH /outlet` (QRIS, rekening) |

### 14.5 Risiko dan pertanyaan terbuka

| ID | Isu | Dampak | Usulan |
|---|---|---|---|
| Q1 | SRS tidak menyatakan apakah huruf pada kode pesanan menyandi kanal (`A-023` hanya contoh) | Bila ya, counter harus per `(day, prefix)` | Asumsi: satu huruf untuk semua kanal; konfirmasi ke product owner |
| Q2 | Zona waktu batas hari tidak eksplisit | Kode pesanan dan laporan bisa meleset satu hari di sekitar tengah malam | Pakai `Asia/Jakarta` dapat dikonfigurasi; uji kasus 23.59/00.01 |
| Q3 | §7.2 memberi `GET /api/orders` hanya untuk Kasir, tetapi FR-KDS-01 membutuhkan daftar pesanan di layar dapur | KDS tidak bisa memuat data awal | Izinkan KITCHEN membaca daftar dengan filter `NEW,PREPARING`; catat sebagai penyimpangan kecil |
| Q4 | SSE dan event bus hanya benar untuk satu instans | Bila API diskalakan > 1 instans, event tidak sampai ke tab di instans lain | Tetap 1 instans per outlet; bila perlu, `LISTEN/NOTIFY` |
| Q5 | Retensi data tidak ditentukan | Laporan dan CSV tumbuh tanpa batas | Simpan ≥ 1 tahun; arsipkan pesanan lebih lama ke tabel `ArchivedOrder` (belum dirancang) |
| Q6 | SRS tidak mendefinisikan refund; pembayaran yang sudah tercatat tidak bisa ditarik | Pesanan lunas tidak dapat dibatalkan (`409 ORDER_PAID_CANNOT_CANCEL`) | Untuk tutorial: koreksi manual di luar sistem; iterasi berikutnya: `POST /payments/{id}/refund` (`API.md` Q1) |
| R1 | Token QR adalah kapabilitas pembawa (bearer) yang tercetak di meja | Siapa pun yang memotret QR dapat memesan untuk meja itu | Token 128-bit, rotasi token dari pengaturan, pembatasan laju, dan kasir dapat membatalkan pesanan `NEW` (FR-QR-03) |
| R2 | Konfigurasi menentukan perilaku sensitif (mis. Bayar di Awal) | Salah konfigurasi = alur kasir salah | Validator ketat + uji matriks tiga produk + `/api/config` ditampilkan di layar pengaturan |
| R3 | `unitPrice` snapshot dapat menyimpang dari harga menu | Laporan margin keliru bila harga berubah | Snapshot adalah perilaku yang diminta (§3.3); laporkan berdasarkan snapshot, bukan harga terkini |
| R4 | Satu semester, 27 fitur | Lingkup melebihi waktu | Iterasi 1–4 sudah menghasilkan produk utuh P1; fitur 5–7 boleh dipangkas sesuai waktu |

Nomor `Q` dan `R` di sini bersifat lokal untuk dokumen ini. Padanannya di `API.md` §11: `Q1`↔`Q2` (huruf kode), `Q3`↔`Q3` (akses KITCHEN), `Q5`↔`Q7` (retensi), `Q6`↔`Q1` (refund). Pertanyaan API lainnya bersifat detail kontrak dan tidak memerlukan keputusan arsitektur: `origin` sudah dijawab D11, sedangkan sunting bersamaan, bentuk struk, nama pelanggan QR, ukuran `qrisImage`, dan kunci pembatasan laju dibahas di `API.md` §11.

---

*Dokumen ini adalah turunan SRS dan tidak menggantikan SRS. Bila keduanya bertentangan, SRS yang berlaku; perbedaan dicatat sebagai pertanyaan terbuka di §14.5.*
