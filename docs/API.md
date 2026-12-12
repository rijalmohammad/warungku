# Desain API WarungKu

Spesifikasi kontrak REST dan SSE untuk lini produk WarungKu.
Turunan dari `docs/SRS.pdf` (§3, §5, §6, §7) dan `docs/ARCHITECTURE.md` (§7–§10).

| | |
|---|---|
| Status | Draf desain API, siap ditinjau |
| Cakupan | Seluruh produk P1, P2, P3; 39 endpoint `/api` + 2 endpoint kesehatan |
| Pembaca | Pengembang backend, pengembang frontend, penguji |
| Sumber kebenaran | Dokumen ini untuk bentuk kontrak; SRS untuk kebutuhan; arsitektur untuk keputusan internal |

**Cara membaca.** Bagian 2–6 berlaku untuk semua endpoint. Bagian 7 adalah spesifikasi per endpoint. Bagian 8 memuat aturan bisnis yang menyeberangi beberapa endpoint. Bagian 10 memetakan setiap kebutuhan fungsional ke endpoint yang mewujudkannya.

Penanda **`[perluasan]`** berarti endpoint tersebut tidak ada di matriks SRS §7.2, tetapi dibutuhkan oleh FR atau layar di SRS §7.1. Daftar lengkapnya di §1.3.

---

## Daftar isi

1. [Ruang lingkup dan prinsip](#1-ruang-lingkup-dan-prinsip)
2. [Konvensi umum](#2-konvensi-umum)
3. [Autentikasi dan sesi](#3-autentikasi-dan-sesi)
4. [Otorisasi](#4-otorisasi)
5. [Katalog error](#5-katalog-error)
6. [Skema resource](#6-skema-resource)
7. [Spesifikasi endpoint](#7-spesifikasi-endpoint)
8. [Aturan lintas-endpoint](#8-aturan-lintas-endpoint)
9. [Kontrak CSV](#9-kontrak-csv)
10. [Keterlacakan](#10-keterlacakan)
11. [Celah dan pertanyaan terbuka](#11-celah-dan-pertanyaan-terbuka)
12. [Lampiran: alur lengkap](#12-lampiran-alur-lengkap)

---

## 1. Ruang lingkup dan prinsip

### 1.1 Prinsip kontrak

| # | Prinsip | Konsekuensi |
|---|---|---|
| P1 | **Server adalah satu-satunya sumber kebenaran uang.** | Klien tidak pernah mengirim `total`, `unitPrice`, `lineTotal`, `change`, `paid`, atau `code`. Server menghitung dan mengembalikannya. |
| P2 | **Uang adalah integer rupiah.** | Tidak ada desimal dan tidak ada string berformat. `25000`, bukan `25000.00` dan bukan `"Rp25.000"`. Nilai bukan integer → `400 VALIDATION_ERROR`. |
| P3 | **Fitur yang tidak dipilih tidak ada.** | Route tidak terpasang → `404 FEATURE_DISABLED`. Bukan `403`, karena `403` membocorkan bahwa fitur itu ada. |
| P4 | **Peran yang salah ditolak, bukan disembunyikan.** | Route ada, peran tidak berhak → `403 FORBIDDEN`. |
| P5 | **Kesalahan selalu berbentuk sama.** | `{ "error": "<CODE>", "message": "<pesan lokal>" }`. Klien bercabang pada `error`, bukan pada `message`. |
| P6 | **Hari operasional mengikuti zona outlet.** | `day` dan laporan memakai `Asia/Jakarta` (dapat dikonfigurasi), bukan UTC. |
| P7 | **Pembuatan pesanan idempoten.** | `Idempotency-Key` wajib, sehingga retry setelah koneksi putus tidak menggandakan pesanan. |
| P8 | **Satu klien, satu server, satu versi.** | Tidak ada versi di URL. Klien dan server dirilis bersama; perubahan yang merusak kontrak harus mengubah dokumen ini. |

### 1.2 Di luar cakupan API

- Pembayaran daring dan verifikasi otomatis QRIS/transfer (dicatat manual oleh kasir).
- Login pelanggan, riwayat pesanan pelanggan, dan pembayaran mandiri.
- Manajemen stok, akuntansi, penggajian, multi-cabang, penjadwalan kurir.
- Unggah berkas umum; hanya `photoUrl` (tautan) dan `qrisImage` (data URI) yang diterima.
- Refund dan pembatalan pembayaran (lihat §11, Q1).

### 1.3 Usulan perluasan terhadap SRS §7.2

Empat belas endpoint berikut tidak tercantum di matriks SRS, tetapi dituntut oleh FR atau layar. Semuanya ditandai `[perluasan]` di §7.

| # | Endpoint | Dituntut oleh | Alasan |
|---|---|---|---|
| E1 | `POST /api/auth/logout` | NFR-06 | Sesi harus dapat diakhiri atas permintaan pengguna |
| E2 | `GET /api/auth/me` | §7.1 layar Login | SPA memulihkan identitas, peran, dan sisa masa sesi |
| E3 | `GET /api/orders/{id}` | Layar Pembayaran, Ubah Pesanan, FR-PAY-07 | SRS hanya menyediakan daftar; layar butuh satu pesanan |
| E4 | `PATCH /api/categories/{id}` | FR-MENU-03 | "Mengatur urutan tampil kategori" butuh perubahan `sortOrder` |
| E5 | `DELETE /api/categories/{id}` | FR-MENU-03 | Pengelolaan kategori mencakup penghapusan |
| E6 | `PATCH /api/option-groups/{id}` | FR-MENU-04 | "Mengelola grup opsi dan pilihannya" butuh perubahan |
| E7 | `DELETE /api/option-groups/{id}` | FR-MENU-04 | idem |
| E8 | `PATCH /api/tables/{id}` | FR-TBL-01 | "Menambah, **mengubah**, dan menghapus meja" |
| E9 | `DELETE /api/tables/{id}` | FR-TBL-01 | idem |
| E10 | `PATCH /api/users/{id}` | FR-USR-01 | "Menonaktifkan dan **mengubah** akun staf" |
| E11 | `PATCH /api/outlet` | Layar Pengaturan staf dan outlet | Nama, alamat, gambar QRIS, rekening bank |
| E12 | `PATCH /api/settings/loyalty` | FR-LOY-02, FR-LOY-03 | "Pemilik dapat mengubah nilai ini" |
| E13 | `POST /api/orders/{id}/loyalty` | FR-LOY-01, FR-LOY-03 | Menghubungkan pelanggan dan menukar poin sebelum uang diterima |
| E14 | `POST /api/tables/{id}/qr-token/rotate` | FR-QR-01, risiko R1 arsitektur | Mengganti token QR yang bocor |

Dua penyesuaian non-endpoint juga diusulkan dan dicatat di §11:

- `Order.origin` (`STAFF` atau `SELF_ORDER`) agar FR-QR-03 ("tanda khusus") punya data pendukung.
- `GET /api/orders` diizinkan untuk peran `KITCHEN` dengan filter status terbatas (Q3 arsitektur).

### 1.4 Konvensi penulisan

| Notasi | Arti |
|---|---|
| `{id}` | Integer autoincrement, bukan UUID |
| `{token}` | String acak 128-bit, bukan rahasia pengguna |
| `tanggal` | `YYYY-MM-DD` pada zona outlet |
| `waktu` | ISO-8601 UTC dengan milidetik, mis. `2026-12-12T03:15:00.000Z` |
| `string(n)` | String dengan panjang maksimum `n` karakter |
| `?` | Field opsional |
| `[perluasan]` | Tidak ada di SRS §7.2 |

---

## 2. Konvensi umum

### 2.1 Transport dan basis URL

| Aspek | Aturan |
|---|---|
| Skema | HTTPS wajib di semua lingkungan selain `localhost` |
| Basis | `https://<instalasi>/api` |
| Format | `application/json; charset=utf-8`, kecuali CSV (`text/csv`) dan SSE (`text/event-stream`) |
| Origin | Satu origin; tidak ada header CORS. Permintaan lintas origin ditolak |
| Ukuran body | Maksimum 1 MB; melebihi → `413` |
| Kompresi | `gzip`/`br` untuk JSON; **tidak** untuk SSE |
| Idempotensi HTTP | `GET` tidak mengubah keadaan; `DELETE` mengembalikan `204` dan idempoten |

### 2.2 Header

**Permintaan:**

| Header | Wajib | Keterangan |
|---|---|---|
| `Cookie: sid=…` | Ya, kecuali publik/login | Sesi staf |
| `X-CSRF-Token` | Ya untuk `POST`/`PATCH`/`DELETE` dengan cookie | Dicocokkan dengan cookie `csrf` |
| `Idempotency-Key` | Ya untuk `POST /api/orders` dan `POST /api/public/tables/{token}/orders` | UUID v4 |
| `X-Request-Id` | Tidak | Bila diisi, dipakai di log dan dikembalikan |
| `Content-Type` | Ya untuk body | `application/json` |
| `Accept-Language` | Tidak | Diabaikan; bahasa ditentukan konfigurasi produk |

**Respons:**

| Header | Keterangan |
|---|---|
| `X-Request-Id` | Selalu ada, untuk korelasi log |
| `Set-Cookie` | Hanya pada login/logout |
| `Idempotent-Replay: true` | Hanya bila respons diputar ulang dari `Idempotency-Key` |
| `Cache-Control: no-store` | Semua respons `/api` |

### 2.3 Format data

| Tipe | Aturan | Contoh |
|---|---|---|
| Uang | Integer rupiah, `0 ≤ nilai ≤ 100000000` | `47000` |
| ID | Integer positif | `418` |
| Waktu | ISO-8601 UTC | `2026-12-12T03:15:00.000Z` |
| Tanggal operasional | `YYYY-MM-DD`, dihitung di zona outlet | `2026-12-12` |
| Enum | `SCREAMING_SNAKE_CASE` persis SRS §3.2 | `DINE_IN`, `BANK_TRANSFER` |
| Boolean | `true`/`false`, bukan `0`/`1` | `"soldOut": true` |
| Null | Field nullable selalu hadir dengan nilai `null`, tidak dihilangkan | `"customerName": null` |
| Telepon | Dinormalisasi ke `08…`; input boleh `+62`, `62`, spasi, atau tanda hubung | `"081234567890"` |
| Token QR | 32 karakter heksadesimal (128 bit) | `"9f2c…"` |

Aturan waktu:

- Klien **tidak pernah** mengirim jam; `createdAt`, `paidAt`, dan `day` ditentukan server.
- Klien mengirim tanggal (`from`, `to`, `date`) untuk filter dan laporan.
- `day` pada pesanan adalah tanggal operasional di zona outlet, bukan tanggal UTC.

### 2.4 Validasi dan batas

| Field | Aturan |
|---|---|
| `name` (menu, kategori, opsi, staf, outlet) | 1–80 karakter setelah trim |
| `description` | ≤ 280 karakter |
| `note` (item pesanan, pembatalan) | ≤ 140 karakter |
| `address` | ≤ 200 karakter |
| `phone` | 8–15 digit setelah normalisasi |
| `email` | Format email, ≤ 120 karakter, unik tanpa peduli huruf besar/kecil |
| `password` | 8–72 karakter |
| `price`, `priceDelta` | Integer `0 ≤ x ≤ 10000000`; `priceDelta` boleh negatif sampai `-1000000` |
| `quantity` | Integer `1–99` |
| `fee` (ongkos kirim) | Integer `0–100000` |
| `amount` (pembayaran) | Integer `> 0` |
| `photoUrl` | `http(s)://…`, ≤ 500 karakter |
| `qrisImage` | Data URI `data:image/png;base64,…` atau `image/jpeg`, ≤ 512 KB setelah decode |
| `limit` | `1–200`, bawaan `50` |
| `from`, `to` | `YYYY-MM-DD`; `from ≤ to`; rentang ≤ 366 hari |

String di-trim sebelum validasi. String kosong dianggap tidak dikirim kecuali dinyatakan lain. Angka yang dikirim sebagai string (`"25000"`) ditolak — klien wajib mengirim angka.

### 2.5 Paginasi

Hanya daftar pesanan yang berpaginasi; menu (≤ 50), meja (≤ 30), dan pengguna (≤ 20) dikembalikan utuh dalam satu respons.

```
GET /api/orders?limit=50&cursor=eyJjIjoiMjAyNi0xMi0xMlQwMzoxNSIsImkiOjQxOH0
```

```json
{
  "data": [ { "id": 418, "code": "A-023", "…": "…" } ],
  "nextCursor": "eyJjIjoiMjAyNi0xMi0xMlQwMzoxMCIsImkiOjQxMH0"
}
```

- Urutan tetap: `createdAt DESC, id DESC`.
- `cursor` adalah base64url dari `{createdAt, id}`; tidak transparan dan tidak boleh dirakit klien.
- `nextCursor: null` berarti tidak ada halaman berikutnya.
- Cursor rusak → `400 INVALID_CURSOR`.
- `limit` di luar batas → `400 VALIDATION_ERROR`, bukan diam-diam dijepit.

### 2.6 Idempotensi

Berlaku untuk pembuatan pesanan (staf dan publik), sesuai NFR-05.

| Kondisi | Perilaku |
|---|---|
| Key belum pernah dilihat | Proses normal, simpan `(key, hash body, respons)`, balas `201` |
| Key ada, hash body sama | Balas respons tersimpan apa adanya + `Idempotent-Replay: true` |
| Key ada, hash body berbeda | `409 CONFLICT` |
| Key tidak ada di header | `400 IDEMPOTENCY_KEY_REQUIRED` |
| Key bukan UUID v4 | `400 VALIDATION_ERROR` |
| Umur key > 24 jam | Dianggap belum pernah dilihat (job pembersih harian) |

Response body yang diputar ulang adalah respons sukses pertama, termasuk `id` dan `code`. Klien tidak boleh membuat key baru saat mengulang pengiriman draf yang sama.

### 2.7 Pembatasan laju

| Endpoint | Batas | Kunci | Respons |
|---|---|---|---|
| `POST /api/auth/login` | 10 / 15 menit | IP + email | `429 RATE_LIMITED`, `Retry-After` detik |
| `POST /api/public/tables/{token}/orders` | 30 / menit | token meja | idem |
| `GET /api/public/tables/{token}/menu` | 120 / menit | token meja | idem |
| Endpoint staf lain | 600 / menit | `staffId` | idem |

### 2.8 Amplop error

Satu bentuk untuk semua kegagalan:

```json
{
  "error": "ORDER_NOT_PAID",
  "message": "Order belum dibayar"
}
```

- `error` adalah kode stabil yang dibaca klien; `message` adalah teks siap tampil sesuai bahasa produk.
- Field tambahan hanya `details`, dan hanya untuk `VALIDATION_ERROR`:

```json
{
  "error": "VALIDATION_ERROR",
  "message": "Data tidak valid",
  "details": [
    { "field": "items[0].quantity", "message": "Harus bilangan bulat 1–99" },
    { "field": "delivery.fee", "message": "Wajib diisi untuk kanal DELIVERY" }
  ]
}
```

- `details` tidak pernah memuat nilai rahasia (kata sandi, token).
- Kesalahan tak terduga → `500 INTERNAL_ERROR` dengan pesan generik; detail hanya di log.

### 2.9 Urutan middleware

Setiap permintaan melewati urutan tetap. Urutan ini menjelaskan mengapa kode error tertentu menang atas yang lain.

```
X-Request-Id → log → body parser (1 MB) → sesi
  → CSRF (non-GET) → RBAC (peran) → feature guard (fitur)
  → validasi body/query → handler → pemetaan error
```

Konsekuensi:

- Tanpa sesi → `401`, bahkan bila body juga salah.
- Peran salah → `403`, bahkan bila fitur mati (jangan membocorkan bentuk produk ke peran yang tidak berhak).
- Fitur mati → `404`, bahkan bila body salah.
- Validasi baru berjalan setelah ketiganya lolos.

---

## 3. Autentikasi dan sesi

### 3.1 Model sesi

| Aspek | Keputusan |
|---|---|
| Penyimpanan | Tabel `Session`: `id`, `staffId`, `tokenHash` (SHA-256), `csrfHash`, `expiresAt`, `createdAt`, `lastSeenAt` |
| Token | 32 byte acak, dikirim sebagai cookie `sid`; server hanya menyimpan hash |
| Masa berlaku | Absolut 12 jam sejak login (NFR-06); tidak diperpanjang otomatis |
| Pencabutan | Logout menghapus baris; menonaktifkan staf memutus semua sesinya |
| Konkurensi | Satu staf boleh punya beberapa sesi (kasir di dua perangkat) |
| Transport | `HttpOnly; Secure; SameSite=Lax; Path=/` |

### 3.2 Cookie

| Cookie | Isi | Flags | Umur |
|---|---|---|---|
| `sid` | Token sesi | `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` | 12 jam |
| `csrf` | Token CSRF acak 32 byte | `Secure`, `SameSite=Lax`, `Path=/` (dapat dibaca JS) | 12 jam |

### 3.3 CSRF

- `POST`, `PATCH`, dan `DELETE` yang membawa cookie `sid` wajib menyertakan `X-CSRF-Token` yang nilainya sama dengan cookie `csrf`.
- Hilang atau tidak cocok → `403 CSRF_INVALID`.
- Dikecualikan: `POST /api/auth/login` (belum ada sesi) dan seluruh `/api/public/*` (tidak memakai cookie).
- Klien membaca cookie `csrf` saat boot dan mengirimkannya pada setiap permintaan tulis.

### 3.4 Siklus hidup

```mermaid
stateDiagram-v2
    [*] --> Anonim
    Anonim --> Aktif: POST /auth/login (200 + cookie)
    Aktif --> Aktif: permintaan dengan sesi valid
    Aktif --> Kedaluwarsa: 12 jam sejak login
    Aktif --> Anonim: POST /auth/logout (204)
    Aktif --> Anonim: staf dinonaktifkan (active=false)
    Kedaluwarsa --> Anonim: permintaan berikutnya → 401 SESSION_EXPIRED
```

Perbedaan kode `401`:

| Kode | Kapan | Tindakan klien |
|---|---|---|
| `UNAUTHENTICATED` | Tidak ada cookie `sid` | Arahkan ke `/login` |
| `SESSION_EXPIRED` | Cookie ada, sesi tidak ditemukan atau lewat 12 jam | Hapus keadaan lokal, arahkan ke `/login` |
| `INVALID_CREDENTIALS` | Login dengan email/kata sandi salah | Tampilkan pesan, biarkan pengguna mencoba |
| `STAFF_INACTIVE` | Login dengan akun `active = false` | Tampilkan pesan, jangan ulangi otomatis |

### 3.5 Login dan pembatasan

- Email dicocokkan tanpa peduli huruf besar/kecil.
- Kata sandi diverifikasi dengan argon2id; hash tidak pernah dikembalikan.
- Kegagalan tidak membedakan "email tidak ada" dan "kata sandi salah".
- Setelah 10 kegagalan dalam 15 menit untuk pasangan IP+email, balasan menjadi `429` selama jendela berjalan.
- Login berhasil menghapus penghitung kegagalan dan membuat sesi baru (sesi lama tetap hidup sampai kedaluwarsa).

---

## 4. Otorisasi

### 4.1 Peran

| Peran | Label UI | Cakupan |
|---|---|---|
| `OWNER` | Pemilik | Semua pengaturan, menu, meja, laporan, akun staf |
| `CASHIER` | Kasir | Pesanan, pembayaran, meja (baca), pelanggan |
| `KITCHEN` | Dapur | Layar dapur saja: baca pesanan aktif, `PREPARING → READY` |

Satu akun boleh memegang beberapa peran. Bila satu peran cukup, permintaan diizinkan; pemeriksaan bersifat "punya salah satu peran yang dibutuhkan".

### 4.2 Matriks endpoint

| # | Metode & path | Peran | Fitur |
|---|---|---|---|
| 1 | `POST /api/auth/login` | Publik | Inti |
| 2 | `POST /api/auth/logout` | Semua staf | Inti |
| 3 | `GET /api/auth/me` | Semua staf | Inti |
| 4 | `GET /api/config` | Semua staf | Inti |
| 5 | `GET /api/menu-items` | Semua staf | Inti |
| 6 | `POST /api/menu-items` | `OWNER` | Inti |
| 7 | `PATCH /api/menu-items/{id}` | `OWNER`; `CASHIER` hanya `soldOut` | Inti |
| 8 | `DELETE /api/menu-items/{id}` | `OWNER` | Inti |
| 9 | `GET /api/categories` | `OWNER` | Kategori Menu |
| 10 | `POST /api/categories` | `OWNER` | Kategori Menu |
| 11 | `PATCH /api/categories/{id}` | `OWNER` | Kategori Menu |
| 12 | `DELETE /api/categories/{id}` | `OWNER` | Kategori Menu |
| 13 | `GET /api/menu-items/{id}/option-groups` | `OWNER` | Opsi Item |
| 14 | `POST /api/menu-items/{id}/option-groups` | `OWNER` | Opsi Item |
| 15 | `PATCH /api/option-groups/{id}` | `OWNER` | Opsi Item |
| 16 | `DELETE /api/option-groups/{id}` | `OWNER` | Opsi Item |
| 17 | `GET /api/orders` | `CASHIER`, `KITCHEN` (terbatas), `OWNER` | Inti |
| 18 | `POST /api/orders` | `CASHIER` | Inti |
| 19 | `GET /api/orders/{id}` | `CASHIER`, `KITCHEN`, `OWNER` | Inti |
| 20 | `PATCH /api/orders/{id}` | `CASHIER` | Inti |
| 21 | `POST /api/orders/{id}/status` | `CASHIER`; `KITCHEN` hanya `PREPARING → READY` | Inti |
| 22 | `POST /api/orders/{id}/payments` | `CASHIER` | Inti |
| 23 | `POST /api/orders/{id}/loyalty` | `CASHIER` | Poin Loyalitas |
| 24 | `GET /api/tables` | `CASHIER`, `OWNER` | Manajemen Meja |
| 25 | `POST /api/tables` | `OWNER` | Manajemen Meja |
| 26 | `PATCH /api/tables/{id}` | `OWNER` | Manajemen Meja |
| 27 | `DELETE /api/tables/{id}` | `OWNER` | Manajemen Meja |
| 28 | `POST /api/tables/{id}/qr-token/rotate` | `OWNER` | Pesan Mandiri QR |
| 29 | `GET /api/public/tables/{token}/menu` | Publik | Pesan Mandiri QR |
| 30 | `POST /api/public/tables/{token}/orders` | Publik | Pesan Mandiri QR |
| 31 | `GET /api/customers?phone=` | `CASHIER` | Poin Loyalitas |
| 32 | `GET /api/reports/sales` | `OWNER` | Inti |
| 33 | `GET /api/reports/orders.csv` | `OWNER` | Ekspor CSV |
| 34 | `GET /api/users` | `OWNER` | Inti |
| 35 | `POST /api/users` | `OWNER` | Inti |
| 36 | `PATCH /api/users/{id}` | `OWNER` | Inti |
| 37 | `PATCH /api/outlet` | `OWNER` | Inti |
| 38 | `PATCH /api/settings/loyalty` | `OWNER` | Poin Loyalitas |
| 39 | `GET /api/events` | Semua staf | Inti |
| — | `GET /healthz`, `GET /readyz` | Publik | — |

### 4.3 Tiga perilaku penolakan

| Keadaan | Status | Kode | Alasan |
|---|---|---|---|
| Tidak ada sesi | `401` | `UNAUTHENTICATED` | Belum login |
| Sesi lewat 12 jam | `401` | `SESSION_EXPIRED` | Harus login ulang |
| Peran tidak berhak | `403` | `FORBIDDEN` | Route ada, izin kurang |
| Fitur tidak dipilih produk | `404` | `FEATURE_DISABLED` | Menyembunyikan keberadaan fitur |
| Sumber daya tidak ada | `404` | `NOT_FOUND` | ID salah atau sudah dihapus |
| Bukan milik instalasi | `404` | `NOT_FOUND` | Satu instalasi satu outlet; tidak ada kebocoran lintas outlet |

`KITCHEN` yang meminta `GET /api/orders?status=COMPLETED` mendapat `403 FORBIDDEN` (bukan hasil kosong), karena permintaannya di luar cakupan perannya.

### 4.4 Feature guard pada route inti

Sebagian route inti berperilaku berbeda menurut fitur. Route tetap ada, tetapi memvalidasi fitur di dalamnya:

| Route | Pemeriksaan | Kegagalan |
|---|---|---|
| `POST /api/orders` | `channel` harus ada di `features.channels` | `400 CHANNEL_DISABLED` |
| `POST /api/orders` | `tableId` wajib untuk `DINE_IN` | `400 TABLE_REQUIRED` |
| `POST /api/orders/{id}/payments` | `method` harus ada di `features.paymentMethods` | `400 PAYMENT_METHOD_DISABLED` |
| `POST /api/orders/{id}/status` | aturan waktu bayar | `409 ORDER_NOT_PAID` |
| `GET /api/config` | mengirim `features` ke klien | — |

---

## 5. Katalog error

Semua kode yang mungkin muncul, dikelompokkan menurut status HTTP. Klien bercabang pada kolom **Kode**.

### 5.1 400 — permintaan tidak valid

| Kode | Pesan Bahasa Indonesia | Pemicu |
|---|---|---|
| `VALIDATION_ERROR` | Data tidak valid | Body/query gagal skema; lihat `details` |
| `IDEMPOTENCY_KEY_REQUIRED` | Header Idempotency-Key wajib diisi | `POST` pesanan tanpa header |
| `CHANNEL_DISABLED` | Kanal tidak tersedia pada produk ini | `channel` tidak dipilih di konfigurasi |
| `PAYMENT_METHOD_DISABLED` | Metode pembayaran tidak tersedia pada produk ini | `method` tidak dipilih di konfigurasi |
| `TABLE_REQUIRED` | Pesanan makan di tempat wajib memilih meja | `DINE_IN` tanpa `tableId` |
| `CUSTOMER_NAME_REQUIRED` | Pesanan bawa pulang wajib mengisi nama pelanggan | `TAKEAWAY` tanpa `customerName` |
| `DELIVERY_DETAILS_REQUIRED` | Pesanan antar wajib mengisi nama penerima, telepon, dan alamat | `DELIVERY` tanpa `delivery` lengkap |
| `DELIVERY_FEE_INVALID` | Ongkos kirim tidak valid | `fee` di luar `0–100000` |
| `ORDER_ITEMS_EMPTY` | Pesanan harus berisi minimal satu item | `items: []` |
| `OPTION_REQUIRED` | Grup opsi wajib belum dipilih | Grup `required` tanpa pilihan |
| `OPTION_CHOICE_INVALID` | Pilihan opsi tidak sesuai dengan item menu | Choice bukan milik item, atau dua pilihan pada grup tunggal |
| `POINTS_EXCEED_LIMIT` | Penukaran poin melebihi batas 50% pesanan | `redeemPoints × pointValue` melebihi batas |
| `INSUFFICIENT_POINTS` | Poin pelanggan tidak cukup | `redeemPoints` > saldo |
| `PAYMENT_AMOUNT_INVALID` | Jumlah pembayaran harus lebih dari nol dan tidak melebihi sisa tagihan | `amount ≤ 0` atau `amount` melebihi `total − paidAmount` |
| `CASH_RECEIVED_INSUFFICIENT` | Uang diterima kurang dari jumlah pembayaran | `cashReceived < amount` |
| `SENDER_NAME_REQUIRED` | Nama pengirim wajib untuk transfer bank | `BANK_TRANSFER` tanpa `senderName` |
| `INVALID_DATE_RANGE` | Rentang tanggal tidak valid | `from > to` atau rentang > 366 hari |
| `INVALID_CURSOR` | Cursor tidak valid | Cursor rusak atau bukan keluaran server |

### 5.2 401 — belum terautentikasi

| Kode | Pesan | Pemicu |
|---|---|---|
| `UNAUTHENTICATED` | Silakan masuk terlebih dahulu | Tidak ada cookie `sid` |
| `SESSION_EXPIRED` | Sesi sudah berakhir, silakan masuk lagi | Sesi tidak ditemukan atau lewat 12 jam |
| `INVALID_CREDENTIALS` | Email atau kata sandi salah | Login gagal |

### 5.3 403 — terautentikasi, tidak berhak

| Kode | Pesan | Pemicu |
|---|---|---|
| `FORBIDDEN` | Anda tidak memiliki akses untuk tindakan ini | Peran tidak mencakup operasi |
| `CSRF_INVALID` | Token CSRF tidak valid | Header hilang/tidak cocok |
| `STAFF_INACTIVE` | Akun staf tidak aktif | Login dengan `active = false` |

### 5.4 404 — tidak ditemukan atau tidak tersedia

| Kode | Pesan | Pemicu |
|---|---|---|
| `NOT_FOUND` | Data tidak ditemukan | ID tidak ada |
| `FEATURE_DISABLED` | Fitur tidak tersedia pada produk ini | Route modul nonaktif |
| `INVALID_QR_TOKEN` | Kode QR tidak valid | Token meja tidak dikenal |
| `CUSTOMER_NOT_FOUND` | Pelanggan belum terdaftar | `?phone=` tidak cocok |

### 5.5 409 — konflik keadaan

| Kode | Pesan | Pemicu |
|---|---|---|
| `ORDER_NOT_PAID` | Order belum dibayar | Transisi dilarang `PaymentTimingPolicy` |
| `ORDER_STATUS_INVALID` | Status pesanan tidak mengizinkan tindakan ini | Transisi tidak ada di tabel §8.1 |
| `ORDER_PAID_CANNOT_CANCEL` | Pesanan yang sudah dibayar tidak dapat dibatalkan | Pembatalan pesanan lunas (lihat §11 Q1) |
| `ORDER_LOCKED` | Pesanan tidak dapat diubah pada keadaan ini | `PATCH` pada status selain `NEW`, sudah ada pembayaran, atau loyalitas diubah setelah lunas |
| `MENU_ITEM_UNAVAILABLE` | Item menu sedang habis atau tidak tersedia | `soldOut = true` saat dipesan |
| `MENU_ITEM_IN_USE` | Item menu dipakai pesanan yang masih terbuka | `DELETE` menu item |
| `CATEGORY_IN_USE` | Kategori masih memiliki item menu | `DELETE` kategori |
| `TABLE_IN_USE` | Meja masih memiliki pesanan terbuka | `DELETE` meja |
| `EMAIL_TAKEN` | Email sudah dipakai staf lain | `POST`/`PATCH` pengguna |
| `LAST_OWNER_REQUIRED` | Minimal harus ada satu pemilik aktif | Menonaktifkan/menurunkan pemilik terakhir |
| `CONFLICT` | Permintaan bertentangan dengan data terbaru | `Idempotency-Key` sama dengan body berbeda |

### 5.6 413, 429, 500

| Kode | Status | Pesan | Pemicu |
|---|---|---|---|
| `PAYLOAD_TOO_LARGE` | 413 | Ukuran data melebihi batas | Body > 1 MB |
| `RATE_LIMITED` | 429 | Terlalu banyak permintaan, coba lagi nanti | Batas §2.7 |
| `INTERNAL_ERROR` | 500 | Terjadi kesalahan pada server | Kesalahan tak terduga |

---

## 6. Skema resource

Bentuk JSON di bawah adalah kontrak. Endpoint di §7 merujuk ke sini, sehingga satu resource hanya punya satu definisi.

### 6.1 `ProductConfig` — respons `GET /api/config`

| Field | Tipe | Keterangan |
|---|---|---|
| `product` | string | Nama produk, mis. `"Kafe Dine-in"` |
| `timezone` | string | Zona outlet, mis. `"Asia/Jakarta"` |
| `locale` | `"id" \| "en"` | Bahasa antarmuka dan pesan error |
| `features` | object | Cermin konfigurasi produk (§7.2 arsitektur) |
| `features.channels` | `Channel[]` | Kanal yang aktif |
| `features.paymentMethods` | `PaymentMethod[]` | Metode yang aktif; selalu memuat `CASH` |
| `features.paymentTiming` | `"PAY_FIRST" \| "PAY_LATER"` | Waktu bayar |
| `features.*` | boolean | `menuCategories`, `itemOptions`, `tableManagement`, `qrSelfOrder`, `kitchenDisplay`, `loyaltyPoints`, `csvExport` |
| `features.language` | `"id" \| "en"` | Sama dengan `locale` |
| `loyalty` | object \| null | `null` bila `loyaltyPoints` mati |
| `loyalty.rupiahPerPoint` | integer | Bawaan `10000` |
| `loyalty.pointValue` | integer | Rupiah per poin saat ditukar, bawaan `100` |
| `loyalty.maxRedeemPercent` | integer | Bawaan `50` |
| `outlet` | object | `name`, `address`, `qrisImage`, `bankAccount` |
| `screens` | `Screen[]` | `{ path, roles, navKey }` untuk router klien |

```json
{
  "product": "Kafe Dine-in",
  "timezone": "Asia/Jakarta",
  "locale": "id",
  "features": {
    "menuCategories": true,
    "itemOptions": true,
    "channels": ["DINE_IN", "TAKEAWAY"],
    "tableManagement": true,
    "qrSelfOrder": true,
    "kitchenDisplay": true,
    "paymentMethods": ["CASH", "QRIS"],
    "paymentTiming": "PAY_LATER",
    "loyaltyPoints": true,
    "csvExport": false,
    "language": "id"
  },
  "loyalty": { "rupiahPerPoint": 10000, "pointValue": 100, "maxRedeemPercent": 50 },
  "outlet": {
    "name": "Kafe Senja",
    "address": "Jl. Kaliurang No. 10, Yogyakarta",
    "qrisImage": "data:image/png;base64,iVBORw0KGgo…",
    "bankAccount": "BCA 1234567890 a.n. Kafe Senja"
  },
  "screens": [
    { "path": "/orders", "roles": ["CASHIER"], "navKey": "nav.orders" },
    { "path": "/kitchen", "roles": ["KITCHEN", "OWNER", "CASHIER"], "navKey": "nav.kitchen" }
  ]
}
```

### 6.2 `Staff`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `name` | string(80) | |
| `email` | string(120) | Unik, disimpan huruf kecil |
| `roles` | `Role[]` | Minimal satu |
| `active` | boolean | `false` memutus semua sesi |
| `createdAt` | waktu | |

```json
{ "id": 3, "name": "Sari", "email": "sari@warung.id", "roles": ["OWNER"], "active": true, "createdAt": "2026-11-01T02:00:00.000Z" }
```

### 6.3 `Outlet`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | Selalu `1` |
| `name` | string(80) | |
| `address` | string(200) \| null | |
| `qrisImage` | string \| null | Data URI; hanya berarti bila `QRIS` aktif |
| `bankAccount` | string(120) \| null | Teks bebas; hanya berarti bila `BANK_TRANSFER` aktif |
| `timezone` | string | |
| `updatedAt` | waktu | |

```json
{
  "id": 1,
  "name": "Kafe Senja",
  "address": "Jl. Kaliurang No. 10, Yogyakarta",
  "qrisImage": "data:image/png;base64,iVBORw0KGgo…",
  "bankAccount": "BCA 1234567890 a.n. Kafe Senja",
  "timezone": "Asia/Jakarta",
  "updatedAt": "2026-12-10T08:00:00.000Z"
}
```

### 6.4 `Category`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `name` | string(80) | Unik tanpa peduli huruf besar/kecil |
| `sortOrder` | integer | `0–999`; kecil tampil lebih dulu |
| `itemCount` | integer | Jumlah item, dihitung server |

```json
{ "id": 2, "name": "Makanan", "sortOrder": 10, "itemCount": 12 }
```

### 6.5 `MenuItem`, `OptionGroup`, `OptionChoice`

`MenuItem`:

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `name` | string(80) | |
| `price` | integer | Rupiah, `0–10000000` |
| `description` | string(280) \| null | |
| `photoUrl` | string(500) \| null | URL `http(s)` |
| `soldOut` | boolean | Item habis tidak bisa dipesan |
| `categoryId` | integer \| null | `null` bila fitur kategori mati |
| `categoryName` | string \| null | Turunan |
| `optionGroups` | `OptionGroup[]` | `[]` bila fitur opsi mati |
| `createdAt`, `updatedAt` | waktu | |

`OptionGroup`: `{ id, name, multiChoice, required, choices[] }`.
`OptionChoice`: `{ id, name, priceDelta }`; `priceDelta` boleh negatif.

```json
{
  "id": 12,
  "name": "Nasi Goreng",
  "price": 25000,
  "description": "Nasi goreng kampung dengan telur",
  "photoUrl": null,
  "soldOut": false,
  "categoryId": 2,
  "categoryName": "Makanan",
  "optionGroups": [
    {
      "id": 5,
      "name": "Level pedas",
      "multiChoice": false,
      "required": true,
      "choices": [
        { "id": 30, "name": "Level 1", "priceDelta": 0 },
        { "id": 31, "name": "Level 3", "priceDelta": 2000 }
      ]
    }
  ],
  "createdAt": "2026-11-01T02:00:00.000Z",
  "updatedAt": "2026-12-01T02:00:00.000Z"
}
```

### 6.6 `Order`, `OrderItem`, `DeliveryInfo`

`Order`:

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `code` | string | `A-023`, unik per hari operasional |
| `day` | tanggal | Hari operasional di zona outlet |
| `channel` | `Channel` | |
| `origin` | `"STAFF" \| "SELF_ORDER"` | Penanda pesanan QR (FR-QR-03) |
| `status` | `OrderStatus` | |
| `customerName` | string(80) \| null | Wajib untuk `TAKEAWAY` |
| `cancelReason` | string(140) \| null | Terisi bila `CANCELLED` |
| `table` | `{ id, number }` \| null | Wajib untuk `DINE_IN` |
| `delivery` | `DeliveryInfo` \| null | Wajib untuk `DELIVERY` |
| `customer` | `{ id, phone, name, points }` \| null | Terisi bila loyalitas dipakai |
| `items` | `OrderItem[]` | Minimal satu |
| `subtotal` | integer | `Σ lineTotal` |
| `deliveryFee` | integer | `0` bila bukan antar |
| `pointsRedeemed` | integer | Jumlah poin yang ditukar |
| `pointsDiscount` | integer | `pointsRedeemed × pointValue` |
| `total` | integer | `subtotal + deliveryFee − pointsDiscount` |
| `paidAmount` | integer | `Σ payment.amount` |
| `paid` | boolean | `paidAmount ≥ total` |
| `payments` | `Payment[]` | |
| `createdAt`, `updatedAt` | waktu | |
| `completedAt` | waktu \| null | Diisi saat `COMPLETED` |

`OrderItem`:

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `menuItemId` | integer | |
| `name` | string | Salinan nama saat dipesan |
| `quantity` | integer | `1–99` |
| `unitPrice` | integer | Salinan harga + `priceDelta` opsi |
| `lineTotal` | integer | `quantity × unitPrice` |
| `note` | string(140) \| null | |
| `options` | `{ choiceId, name, priceDelta }[]` | Salinan opsi terpilih |

`DeliveryInfo`: `{ recipientName, phone, address, fee }`.

```json
{
  "id": 418,
  "code": "A-023",
  "day": "2026-12-12",
  "channel": "TAKEAWAY",
  "origin": "STAFF",
  "status": "NEW",
  "customerName": "Budi",
  "cancelReason": null,
  "table": null,
  "delivery": null,
  "customer": null,
  "items": [
    {
      "id": 55,
      "menuItemId": 12,
      "name": "Nasi Goreng",
      "quantity": 2,
      "unitPrice": 27000,
      "lineTotal": 54000,
      "note": "tanpa bawang",
      "options": [{ "choiceId": 31, "name": "Level 3", "priceDelta": 2000 }]
    }
  ],
  "subtotal": 54000,
  "deliveryFee": 0,
  "pointsRedeemed": 0,
  "pointsDiscount": 0,
  "total": 54000,
  "paidAmount": 0,
  "paid": false,
  "payments": [],
  "createdAt": "2026-12-12T03:15:00.000Z",
  "updatedAt": "2026-12-12T03:15:00.000Z",
  "completedAt": null
}
```

### 6.7 `Payment`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `method` | `PaymentMethod` | |
| `amount` | integer | Dialokasikan ke pesanan |
| `cashReceived` | integer \| null | Hanya `CASH` |
| `change` | integer \| null | `cashReceived − amount` |
| `senderName` | string(80) \| null | Hanya `BANK_TRANSFER` |
| `paidAt` | waktu | Ditentukan server |
| `staffId`, `staffName` | integer, string | Kasir yang mencatat |

```json
{ "id": 91, "method": "CASH", "amount": 37000, "cashReceived": 50000, "change": 13000, "senderName": null, "paidAt": "2026-12-12T03:20:00.000Z", "staffId": 4, "staffName": "Rina" }
```

### 6.8 `DiningTable`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `number` | integer | Unik, `1–999` |
| `seats` | integer | `1–20` |
| `qrToken` | string | 32 heksadesimal |
| `qrUrl` | string | `https://<host>/t/<token>` |
| `occupied` | boolean | Turunan: ada pesanan terbuka |
| `openOrders` | integer | Jumlah pesanan terbuka |

```json
{ "id": 4, "number": 4, "seats": 4, "qrToken": "9f2c1a7b4e6d8c0f3b5a7d9e1c2b4a6f", "qrUrl": "https://kafe-senja.example/t/9f2c1a7b4e6d8c0f3b5a7d9e1c2b4a6f", "occupied": true, "openOrders": 2 }
```

### 6.9 `Customer`, `PointEntry`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | integer | |
| `name` | string(80) \| null | Tidak diminta saat pembuatan |
| `phone` | string | Normalisasi `08…` |
| `points` | integer | Saldo, `≥ 0` |
| `createdAt` | waktu | |
| `recentEntries` | `PointEntry[]` | Maksimum 20 terbaru |

`PointEntry`: `{ id, points, reason, orderId, createdAt }`; `points` bertanda (`+` dapat, `−` tukar/reversal).

`reason` berpola: `EARN:<kode pesanan>`, `REDEEM:<kode pesanan>`, `REVERSAL:<kode pesanan>`, `ADJUST:<alasan singkat>`.

```json
{
  "id": 7,
  "name": null,
  "phone": "081234567890",
  "points": 12,
  "createdAt": "2026-11-20T04:00:00.000Z",
  "recentEntries": [
    { "id": 34, "points": 3, "reason": "EARN:A-023", "orderId": 418, "createdAt": "2026-12-12T03:21:00.000Z" },
    { "id": 21, "points": -5, "reason": "REDEEM:A-019", "orderId": 401, "createdAt": "2026-12-11T05:00:00.000Z" }
  ]
}
```

### 6.10 `SalesReport`

| Field | Tipe | Keterangan |
|---|---|---|
| `from`, `to` | tanggal | Rentang inklusif |
| `timezone` | string | Zona perhitungan |
| `orderCount` | integer | Pesanan non-`CANCELLED` |
| `revenue` | integer | `Σ total` pesanan non-`CANCELLED` |
| `averageOrderValue` | integer | `floor(revenue / orderCount)`, `0` bila kosong |
| `byMethod` | `{ method, amount, count }[]` | `Σ payment.amount` per metode |
| `byChannel` | `{ channel, amount, count }[]` | `Σ total` per kanal |
| `topItems` | `{ menuItemId, name, quantity, revenue }[]` | Maksimum 5, urut kuantitas menurun |

```json
{
  "from": "2026-12-01",
  "to": "2026-12-12",
  "timezone": "Asia/Jakarta",
  "orderCount": 128,
  "revenue": 4213000,
  "averageOrderValue": 32914,
  "byMethod": [
    { "method": "CASH", "amount": 3000000, "count": 98 },
    { "method": "QRIS", "amount": 1213000, "count": 30 }
  ],
  "byChannel": [
    { "channel": "TAKEAWAY", "amount": 2500000, "count": 80 },
    { "channel": "DINE_IN", "amount": 1713000, "count": 48 }
  ],
  "topItems": [
    { "menuItemId": 12, "name": "Nasi Goreng", "quantity": 210, "revenue": 5250000 }
  ]
}
```

---

## 7. Spesifikasi endpoint

Format setiap entri: peran dan fitur, tujuan, request, respons, error, aturan. Contoh hanya ditampilkan untuk bentuk yang tidak jelas dari tabel.

### 7.1 Autentikasi

#### 7.1.1 `POST /api/auth/login`

**Peran:** Publik · **Fitur:** Inti · **Cookie:** membuat `sid` dan `csrf`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `email` | string(120) | ya | Format email, dibandingkan tanpa peduli huruf besar/kecil |
| `password` | string(72) | ya | Tidak di-trim |

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "sari@warung.id", "password": "rahasia123" }
```

**200 OK**

```json
{
  "staff": { "id": 3, "name": "Sari", "email": "sari@warung.id", "roles": ["OWNER"], "active": true, "createdAt": "2026-11-01T02:00:00.000Z" },
  "session": { "expiresAt": "2026-12-12T15:15:00.000Z" }
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Email/password kosong atau bukan string |
| 401 | `INVALID_CREDENTIALS` | Email tidak ada atau kata sandi salah |
| 403 | `STAFF_INACTIVE` | Akun dinonaktifkan |
| 429 | `RATE_LIMITED` | Lebih dari 10 kegagalan / 15 menit |

**Aturan:** respons tidak pernah membedakan "email tidak terdaftar" dan "kata sandi salah". `expiresAt` adalah 12 jam setelah login dan tidak berubah karena aktivitas.

#### 7.1.2 `POST /api/auth/logout` `[perluasan]`

**Peran:** Semua staf · **Fitur:** Inti · **CSRF:** wajib · **Idempoten:** ya

Menghapus baris sesi milik cookie saat ini, mengosongkan `sid` dan `csrf`.

```http
POST /api/auth/logout
X-CSRF-Token: <cookie csrf>
```

```
204 No Content
Set-Cookie: sid=; Max-Age=0
Set-Cookie: csrf=; Max-Age=0
```

| Status | Kode | Kapan |
|---|---|---|
| 401 | `UNAUTHENTICATED` | Cookie `sid` tidak ada |
| 401 | `SESSION_EXPIRED` | Cookie ada, sesi sudah tidak valid |
| 403 | `CSRF_INVALID` | Header tidak ada atau tidak cocok |

**Aturan:** logout yang berhasil selalu mengosongkan kedua cookie. Bila server menjawab `401`, klien tetap menghapus cookie lokal dan menganggap pengguna sudah keluar.

#### 7.1.3 `GET /api/auth/me` `[perluasan]`

**Peran:** Semua staf · **Fitur:** Inti

**200 OK**

```json
{
  "staff": { "id": 4, "name": "Rina", "email": "rina@warung.id", "roles": ["CASHIER", "KITCHEN"], "active": true, "createdAt": "2026-11-02T02:00:00.000Z" },
  "session": { "expiresAt": "2026-12-12T15:15:00.000Z", "issuedAt": "2026-12-12T03:15:00.000Z" }
}
```

| Status | Kode | Kapan |
|---|---|---|
| 401 | `UNAUTHENTICATED` / `SESSION_EXPIRED` | Tidak ada sesi valid |

**Aturan:** dipakai SPA saat boot untuk memilih layar awal dan menampilkan sisa masa sesi. Staf yang dinonaktifkan setelah login mendapat `401 SESSION_EXPIRED` pada permintaan berikutnya.

### 7.2 Konfigurasi

#### 7.2.1 `GET /api/config`

**Peran:** Semua staf · **Fitur:** Inti

Mengembalikan `ProductConfig` (§6.1). Endpoint ini adalah satu-satunya sumber kebenaran bagi klien tentang fitur mana yang aktif, layar mana yang boleh didaftarkan, dan pengaturan outlet yang ditampilkan.

| Status | Kode | Kapan |
|---|---|---|
| 401 | `UNAUTHENTICATED` / `SESSION_EXPIRED` | Tidak ada sesi |

**Aturan:**

- `features` adalah cermin konfigurasi produk yang sudah divalidasi saat boot; klien tidak boleh menganggap fitur aktif bila kuncinya tidak ada.
- `loyalty` bernilai `null` bila `loyaltyPoints` mati, sehingga klien tidak perlu memeriksa dua tempat.
- `screens` sudah disaring menurut peran staf yang meminta, sehingga `KITCHEN` tidak menerima `/reports`.
- Respons dapat di-cache di memori klien selama sesi berlangsung; konfigurasi tidak berubah tanpa deploy ulang.

### 7.3 Menu

#### 7.3.1 `GET /api/menu-items`

**Peran:** Semua staf · **Fitur:** Inti

| Query | Tipe | Bawaan | Keterangan |
|---|---|---|---|
| `categoryId` | integer | — | Filter kategori; hanya bila fitur kategori aktif |
| `q` | string(80) | — | Pencarian nama, tidak peka huruf besar/kecil |
| `includeSoldOut` | boolean | `true` | `false` menyembunyikan item habis |
| `includeDeleted` | boolean | `false` | Hanya `OWNER`; item terhapus lunak |

**200 OK**

```json
{
  "data": [
    { "id": 12, "name": "Nasi Goreng", "price": 25000, "soldOut": false, "categoryId": 2, "categoryName": "Makanan", "optionGroups": [], "…": "…" }
  ]
}
```

**Aturan:** maksimum 50 item, tanpa paginasi. `optionGroups` selalu `[]` bila fitur opsi mati. Item terhapus tidak muncul pada respons bawaan. `CASHIER` yang mengirim `includeDeleted=true` mendapat `403 FORBIDDEN`; parameter itu hanya untuk `OWNER`.

#### 7.3.2 `POST /api/menu-items`

**Peran:** `OWNER` · **Fitur:** Inti

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | ya | |
| `price` | integer | ya | `0–10000000` |
| `description` | string(280) | tidak | |
| `photoUrl` | string(500) | tidak | `http(s)://` |
| `soldOut` | boolean | tidak | Bawaan `false` |
| `categoryId` | integer \| null | tidak | Wajib `null`/absen bila fitur kategori mati |

```http
POST /api/menu-items
{ "name": "Nasi Goreng", "price": 25000, "description": "Nasi goreng kampung", "categoryId": 2 }
```

**201 Created**

```json
{ "id": 12, "name": "Nasi Goreng", "price": 25000, "description": "Nasi goreng kampung", "photoUrl": null, "soldOut": false, "categoryId": 2, "categoryName": "Makanan", "optionGroups": [], "createdAt": "2026-12-12T03:00:00.000Z", "updatedAt": "2026-12-12T03:00:00.000Z" }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Field tidak valid, atau `categoryId` dikirim saat fitur kategori mati |
| 403 | `FORBIDDEN` | Bukan `OWNER` |
| 404 | `NOT_FOUND` | `categoryId` tidak ada |

#### 7.3.3 `PATCH /api/menu-items/{id}`

**Peran:** `OWNER`; `CASHIER` hanya `{ "soldOut": boolean }` · **Fitur:** Inti

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | tidak | |
| `price` | integer | tidak | Perubahan tidak memengaruhi pesanan lama (snapshot) |
| `description` | string(280) \| null | tidak | `null` menghapus |
| `photoUrl` | string(500) \| null | tidak | |
| `soldOut` | boolean | tidak | `CASHIER` boleh mengubah ini saja |
| `categoryId` | integer \| null | tidak | |

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Field tidak valid |
| 403 | `FORBIDDEN` | `CASHIER` mengirim field selain `soldOut` |
| 404 | `NOT_FOUND` | Item tidak ada atau sudah dihapus |
| 409 | `CONFLICT` | Body kosong (tidak ada field yang diubah) |

**Aturan:** `PATCH` bersifat parsial; field yang absen tidak berubah. `soldOut = true` tidak mengubah pesanan yang sudah ada, hanya mencegah item ditambahkan ke pesanan baru.

#### 7.3.4 `DELETE /api/menu-items/{id}`

**Peran:** `OWNER` · **Fitur:** Inti · **Idempoten:** ya

```
204 No Content
```

| Status | Kode | Kapan |
|---|---|---|
| 403 | `FORBIDDEN` | Bukan `OWNER` |
| 404 | `NOT_FOUND` | Item tidak ada |
| 409 | `MENU_ITEM_IN_USE` | Masih dirujuk pesanan berstatus `NEW`, `PREPARING`, atau `READY` |

**Aturan:** penghapusan bersifat **lunak** (`deletedAt`). Item hilang dari menu dan pencarian, tetapi `OrderItem` lama tetap menunjuk `menuItemId` dan menyimpan salinan nama serta harga. Menghapus item yang hanya dipakai pesanan selesai diizinkan.

#### 7.3.5 `GET /api/categories`

**Peran:** `OWNER` · **Fitur:** Kategori Menu

**200 OK**

```json
{ "data": [ { "id": 1, "name": "Minuman", "sortOrder": 10, "itemCount": 8 }, { "id": 2, "name": "Makanan", "sortOrder": 20, "itemCount": 12 } ] }
```

**Aturan:** diurutkan `sortOrder ASC, id ASC`. `itemCount` hanya menghitung item yang tidak terhapus. Jika fitur mati, route tidak ada → `404 FEATURE_DISABLED`.

#### 7.3.6 `POST /api/categories`

**Peran:** `OWNER` · **Fitur:** Kategori Menu

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | ya | Unik tanpa peduli huruf besar/kecil |
| `sortOrder` | integer | tidak | Bawaan `max(sortOrder) + 10` |

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nama kosong/duplikat, `sortOrder` di luar `0–999` |

**Aturan:** nama duplikat → `400 VALIDATION_ERROR` dengan `details`, bukan `409`, karena ini kesalahan input.

#### 7.3.7 `PATCH /api/categories/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Kategori Menu

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | tidak | Unik |
| `sortOrder` | integer | tidak | `0–999` |

**Aturan:** menukar urutan dua kategori dilakukan dengan dua `PATCH` berurutan; tidak ada endpoint reorder khusus. `categoryName` pada item dihitung ulang otomatis.

#### 7.3.8 `DELETE /api/categories/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Kategori Menu

| Status | Kode | Kapan |
|---|---|---|
| 409 | `CATEGORY_IN_USE` | Masih ada item non-terhapus dengan `categoryId` ini |
| 404 | `NOT_FOUND` | Kategori tidak ada |

**Aturan:** kategori tidak dihapus lunak. Setelah dihapus, `id` tidak dipakai ulang.

#### 7.3.9 `GET /api/menu-items/{id}/option-groups`

**Peran:** `OWNER` · **Fitur:** Opsi Item

**200 OK**

```json
{
  "data": [
    { "id": 5, "name": "Level pedas", "multiChoice": false, "required": true, "choices": [ { "id": 31, "name": "Level 3", "priceDelta": 2000 } ] }
  ]
}
```

#### 7.3.10 `POST /api/menu-items/{id}/option-groups`

**Peran:** `OWNER` · **Fitur:** Opsi Item

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | ya | |
| `multiChoice` | boolean | ya | `false` = pilih tepat satu |
| `required` | boolean | ya | |
| `choices` | array | ya | 1–20 entri |
| `choices[].name` | string(80) | ya | Unik dalam grup |
| `choices[].priceDelta` | integer | tidak | Bawaan `0`; `-1000000…10000000` |

**201 Created**

```json
{
  "id": 5,
  "name": "Level pedas",
  "multiChoice": false,
  "required": true,
  "choices": [
    { "id": 30, "name": "Level 1", "priceDelta": 0 },
    { "id": 31, "name": "Level 3", "priceDelta": 2000 }
  ]
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nama pilihan duplikat, `choices` kosong, atau > 20 |
| 404 | `NOT_FOUND` | Item menu tidak ada |
| 409 | `CONFLICT` | Item sudah punya 10 grup opsi |

**Aturan:** maksimum 10 grup per item. Grup dan pilihan baru langsung terlihat pada `GET /api/menu-items`, tetapi tidak mengubah pesanan lama.

#### 7.3.11 `PATCH /api/option-groups/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Opsi Item

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | tidak | |
| `multiChoice` | boolean | tidak | |
| `required` | boolean | tidak | |
| `choices` | array | tidak | Bila dikirim, menggantikan seluruh daftar |

Semantik `choices` bila dikirim:

| Entri | Perilaku |
|---|---|
| Punya `id` dan ada | Diperbarui (`name`, `priceDelta`) |
| Tanpa `id` | Dibuat baru |
| Tidak disebut | Dihapus |

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nama pilihan duplikat, daftar hasil kosong, atau > 20 |
| 404 | `NOT_FOUND` | Grup tidak ada |

**Aturan:** pilihan yang dihapus tetap tercatat pada `OrderItemOption` pesanan lama karena nilainya disalin saat pesan. Mengubah `required` menjadi `true` tidak memvalidasi ulang pesanan berjalan.

#### 7.3.12 `DELETE /api/option-groups/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Opsi Item

```
204 No Content
```

**Aturan:** menghapus grup menghapus pilihannya. Pesanan lama tidak terpengaruh karena menyimpan salinan.

### 7.4 Pesanan

#### 7.4.1 `GET /api/orders`

**Peran:** `CASHIER`, `OWNER`; `KITCHEN` dengan batas status · **Fitur:** Inti

| Query | Tipe | Bawaan | Keterangan |
|---|---|---|---|
| `status` | `OrderStatus` CSV | semua | `NEW,PREPARING` untuk `KITCHEN` |
| `channel` | `Channel` | semua | |
| `origin` | `STAFF \| SELF_ORDER` | semua | Memfilter pesanan QR |
| `date` | tanggal | — | Satu hari operasional; eksklusif dengan `from`/`to` |
| `from`, `to` | tanggal | — | Rentang inklusif, maksimum 366 hari |
| `tableId` | integer | — | Hanya bila fitur meja aktif |
| `paid` | boolean | — | `false` untuk daftar belum bayar (FR-PAY-06) |
| `q` | string(20) | — | Cari kode pesanan, mis. `A-023` |
| `cursor`, `limit` | string, integer | —, `50` | §2.5 |

```http
GET /api/orders?status=NEW,PREPARING&date=2026-12-12&limit=50
```

**200 OK**

```json
{
  "data": [
    {
      "id": 418, "code": "A-023", "day": "2026-12-12", "channel": "TAKEAWAY",
      "origin": "STAFF", "status": "NEW", "customerName": "Budi",
      "table": null, "delivery": null, "customer": null,
      "items": [ { "id": 55, "menuItemId": 12, "name": "Nasi Goreng", "quantity": 2, "unitPrice": 27000, "lineTotal": 54000, "note": null, "options": [] } ],
      "subtotal": 54000, "deliveryFee": 0, "pointsRedeemed": 0, "pointsDiscount": 0,
      "total": 54000, "paidAmount": 0, "paid": false, "payments": [],
      "createdAt": "2026-12-12T03:15:00.000Z", "updatedAt": "2026-12-12T03:15:00.000Z", "completedAt": null
    }
  ],
  "nextCursor": null
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `INVALID_CURSOR` / `VALIDATION_ERROR` | Cursor rusak, tanggal salah, `date` bersama `from`/`to` |
| 400 | `INVALID_DATE_RANGE` | `from > to` atau rentang > 366 hari |
| 403 | `FORBIDDEN` | `KITCHEN` meminta status di luar `NEW,PREPARING` |

**Aturan:**

- Bila `KITCHEN` tidak mengirim `status`, server memaksa `NEW,PREPARING`.
- Bila `KITCHEN` mengirim subset dari `NEW,PREPARING`, diizinkan; di luar itu `403`.
- Tanpa filter tanggal, yang dikembalikan adalah 50 pesanan terbaru.
- `payments` hanya disertakan ringkas pada daftar (id, method, amount); detail lengkap ada di `GET /api/orders/{id}`.

#### 7.4.2 `POST /api/orders`

**Peran:** `CASHIER` · **Fitur:** Inti · **Header:** `Idempotency-Key` wajib · **Emit:** `order.created`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `channel` | `Channel` | ya | Harus aktif di produk |
| `customerName` | string(80) | `TAKEAWAY` | Wajib untuk bawa pulang |
| `tableId` | integer | `DINE_IN` | Wajib bila fitur meja aktif |
| `delivery` | object | `DELIVERY` | Lihat di bawah |
| `items` | array | ya | 1–50 entri |
| `items[].menuItemId` | integer | ya | Harus ada dan tidak `soldOut` |
| `items[].quantity` | integer | ya | `1–99` |
| `items[].optionChoiceIds` | integer[] | tidak | Semua grup `required` harus terwakili |
| `items[].note` | string(140) | tidak | |

`delivery`: `{ recipientName: string(80), phone: string, address: string(200), fee: integer }` — keempatnya wajib.

```http
POST /api/orders
Idempotency-Key: 3f1c8a9e-5b2d-4f7a-9c1e-8d6b2a4f0c11
Content-Type: application/json

{
  "channel": "TAKEAWAY",
  "customerName": "Budi",
  "items": [
    { "menuItemId": 21, "quantity": 2, "note": "tanpa bawang", "optionChoiceIds": [31] },
    { "menuItemId": 22, "quantity": 1 }
  ]
}
```

**201 Created**

```json
{
  "id": 501,
  "code": "A-024",
  "day": "2026-12-12",
  "channel": "TAKEAWAY",
  "origin": "STAFF",
  "status": "NEW",
  "customerName": "Budi",
  "cancelReason": null,
  "table": null,
  "delivery": null,
  "customer": null,
  "items": [
    { "id": 601, "menuItemId": 21, "name": "Nasi Goreng Spesial", "quantity": 2, "unitPrice": 21000, "lineTotal": 42000, "note": "tanpa bawang", "options": [ { "choiceId": 31, "name": "Level 3", "priceDelta": 2000 } ] },
    { "id": 602, "menuItemId": 22, "name": "Es Teh", "quantity": 1, "unitPrice": 5000, "lineTotal": 5000, "note": null, "options": [] }
  ],
  "subtotal": 47000,
  "deliveryFee": 0,
  "pointsRedeemed": 0,
  "pointsDiscount": 0,
  "total": 47000,
  "paidAmount": 0,
  "paid": false,
  "payments": [],
  "createdAt": "2026-12-12T03:15:00.000Z",
  "updatedAt": "2026-12-12T03:15:00.000Z",
  "completedAt": null
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Header tidak ada |
| 400 | `CHANNEL_DISABLED` | Kanal tidak dipilih produk |
| 400 | `TABLE_REQUIRED` | `DINE_IN` tanpa `tableId` |
| 400 | `CUSTOMER_NAME_REQUIRED` | `TAKEAWAY` tanpa nama |
| 400 | `DELIVERY_DETAILS_REQUIRED` / `DELIVERY_FEE_INVALID` | Data antar tidak lengkap |
| 400 | `ORDER_ITEMS_EMPTY` | `items` kosong |
| 400 | `OPTION_REQUIRED` / `OPTION_CHOICE_INVALID` | Opsi tidak lengkap atau salah item |
| 400 | `VALIDATION_ERROR` | Field lain tidak valid |
| 404 | `NOT_FOUND` | `menuItemId`/`tableId` tidak ada |
| 409 | `MENU_ITEM_UNAVAILABLE` | Item `soldOut` |
| 409 | `CONFLICT` | Key sama, body berbeda |

**Aturan:**

- `unitPrice` = harga item saat ini + `Σ priceDelta` pilihan; disalin ke baris pesanan. Perubahan harga setelahnya tidak mengubah pesanan ini.
- `total` dihitung server: `Σ (quantity × unitPrice) + delivery.fee − pointsDiscount`; klien tidak mengirim `total`.
- `code` dibuat atomik per hari operasional (§8.5 arsitektur); `origin = "STAFF"`.
- Pesanan QR menggunakan endpoint publik (§7.6.2) dengan `origin = "SELF_ORDER"`.
- Meja boleh memiliki lebih dari satu pesanan terbuka; `occupied` hanya boolean turunan.
- Item `soldOut` ditolak `409`, bukan `400`, karena keadaannya berubah, bukan input salah.
- Replay dengan key dan body sama mengembalikan `201` yang sama + `Idempotent-Replay: true`.

#### 7.4.3 `GET /api/orders/{id}` `[perluasan]`

**Peran:** `CASHIER`, `KITCHEN`, `OWNER` · **Fitur:** Inti

Mengembalikan `Order` lengkap termasuk `payments`, dipakai layar pembayaran, ubah pesanan, dan struk (FR-PAY-07).

| Status | Kode | Kapan |
|---|---|---|
| 404 | `NOT_FOUND` | Pesanan tidak ada |

**Aturan:** `KITCHEN` boleh membaca pesanan apa pun yang masih terbuka; pesanan yang sudah `COMPLETED`/`CANCELLED` tetap dapat dibaca untuk keperluan dapur yang terlambat memuat.

#### 7.4.4 `PATCH /api/orders/{id}`

**Peran:** `CASHIER` · **Fitur:** Inti · **Emit:** `order.updated`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `items` | array | ya | Menggantikan seluruh daftar item |
| `items[].menuItemId` | integer | ya | |
| `items[].quantity` | integer | ya | `1–99` |
| `items[].optionChoiceIds` | integer[] | tidak | |
| `items[].note` | string(140) | tidak | |

```http
PATCH /api/orders/418
{ "items": [ { "menuItemId": 12, "quantity": 1, "optionChoiceIds": [31] } ] }
```

**200 OK**

```json
{ "id": 418, "subtotal": 27000, "deliveryFee": 0, "pointsRedeemed": 0, "pointsDiscount": 0, "total": 27000, "paidAmount": 0, "paid": false, "…": "…" }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `ORDER_ITEMS_EMPTY` / `OPTION_REQUIRED` / `OPTION_CHOICE_INVALID` / `VALIDATION_ERROR` | |
| 404 | `NOT_FOUND` | Pesanan tidak ada |
| 409 | `ORDER_LOCKED` | Status bukan `NEW`, **atau** sudah ada pembayaran tercatat |
| 409 | `MENU_ITEM_UNAVAILABLE` | Item habis |

**Aturan:**

- Hanya `NEW` dan **belum ada pembayaran** (`paidAmount = 0`). Setelah uang tercatat, item tidak boleh berubah — mencegah total lebih kecil dari yang sudah dibayar.
- `items` menggantikan daftar lama, bukan menambal. `unitPrice` dihitung ulang dari harga saat ini.
- Penukaran poin dilepas: entri `REDEEM` dibalik, `pointsRedeemed = 0`. Kasir menerapkan ulang lewat §7.4.7 bila perlu.
- `channel`, `tableId`, `delivery`, dan `customerName` **tidak** dapat diubah lewat endpoint ini. Membatalkan dan membuat pesanan baru adalah jalurnya.

#### 7.4.5 `POST /api/orders/{id}/status`

**Peran:** `CASHIER`; `KITCHEN` hanya `PREPARING → READY` · **Fitur:** Inti · **Emit:** `order.status_changed`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `to` | `OrderStatus` | ya | Harus transisi yang sah (§8.1) |
| `cancelReason` | string(140) | ya bila `to = CANCELLED` | Diabaikan untuk transisi lain |

```http
POST /api/orders/418/status
{ "to": "PREPARING" }
```

**200 OK**

```json
{ "id": 418, "status": "PREPARING", "updatedAt": "2026-12-12T03:18:00.000Z", "total": 53500, "paid": true }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | `to` bukan enum, atau `cancelReason` kosong saat membatalkan |
| 403 | `FORBIDDEN` | `KITCHEN` meminta transisi selain `PREPARING → READY` |
| 404 | `NOT_FOUND` | Pesanan tidak ada |
| 409 | `ORDER_NOT_PAID` | `PAY_FIRST` dan mencoba `NEW → PREPARING`, atau `COMPLETED` sebelum lunas |
| 409 | `ORDER_STATUS_INVALID` | Transisi tidak sah atau pesanan sudah `CANCELLED`/`COMPLETED` |
| 409 | `ORDER_PAID_CANNOT_CANCEL` | Membatalkan pesanan yang sudah dibayar |

**Aturan:**

- `COMPLETED` selalu mensyaratkan `paid = true`, di semua produk (aturan universal, bukan variasi).
- `PAY_FIRST` menambah syarat: `NEW → PREPARING` juga mensyaratkan lunas.
- Pembatalan hanya dari `NEW` atau `PREPARING` dan wajib beralasan.
- Pesanan `READY` yang dibatalkan tidak diizinkan; gunakan `COMPLETED` atau biarkan (keputusan SRS).
- Meja otomatis menjadi kosong bila pesanan terakhirnya `COMPLETED` atau `CANCELLED` (§8.4).

#### 7.4.6 `POST /api/orders/{id}/payments`

**Peran:** `CASHIER` · **Fitur:** Inti; metode divalidasi policy · **Emit:** `payment.recorded`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `method` | `PaymentMethod` | ya | Harus aktif di produk |
| `amount` | integer | ya | `> 0` dan `≤ total − paidAmount` |
| `cashReceived` | integer | `CASH` | `≥ amount`; kelebihan menjadi kembalian |
| `senderName` | string(80) | `BANK_TRANSFER` | |
| `customerPhone` | string | tidak | **Tidak dipakai**; loyalitas lewat §7.4.7 |

```http
POST /api/orders/418/payments
{ "method": "CASH", "amount": 53500, "cashReceived": 60000 }
```

**201 Created**

```json
{
  "payment": {
    "id": 91, "method": "CASH", "amount": 53500, "cashReceived": 60000,
    "change": 6500, "senderName": null,
    "paidAt": "2026-12-12T03:20:00.000Z", "staffId": 4, "staffName": "Rina"
  },
  "order": {
    "id": 418, "total": 53500, "paidAmount": 53500, "paid": true,
    "pointsEarned": 5, "customerId": 7
  }
}
```

> Skenario SRS §5.11 tetap berlaku apa adanya: untuk pesanan bertotal Rp37.000, kasir memasukkan Rp50.000 diterima, dan sistem menampilkan kembalian Rp13.000.

| Status | Kode | Kapan |
|---|---|---|
| 400 | `PAYMENT_METHOD_DISABLED` | Metode tidak dipilih produk |
| 400 | `PAYMENT_AMOUNT_INVALID` | `amount ≤ 0` atau melebihi sisa tagihan |
| 400 | `CASH_RECEIVED_INSUFFICIENT` | `cashReceived < amount` |
| 400 | `SENDER_NAME_REQUIRED` | Transfer tanpa nama pengirim |
| 404 | `NOT_FOUND` | Pesanan tidak ada |
| 409 | `ORDER_STATUS_INVALID` | Pesanan `CANCELLED` atau `COMPLETED` |

**Aturan:**

- `change = cashReceived − amount`; hanya untuk `CASH`. Metode lain dengan `cashReceived` → `400 VALIDATION_ERROR`.
- Pembayaran berlebih untuk non-tunai ditolak; untuk tunai, `amount` tetap jumlah yang dialokasikan dan kelebihan dikembalikan sebagai kembalian.
- Beberapa pembayaran diperbolehkan (mis. Rp20.000 tunai + Rp17.000 QRIS).
- Saat `paidAmount ≥ total`: `paid = true`; bila pelanggan terpasang, poin `floor(total / rupiahPerPoint)` ditulis **satu kali** sebagai `EARN:<code>`.
- `idempoten`: tidak. Klien menonaktifkan tombol setelah dikirim dan mengandalkan `GET /api/orders/{id}` untuk memastikan hasil.
- `QRIS` hanya menampilkan gambar QRIS outlet dari `GET /api/config`; tidak ada panggilan ke penyedia pembayaran.

#### 7.4.7 `POST /api/orders/{id}/loyalty` `[perluasan]`

**Peran:** `CASHIER` · **Fitur:** Poin Loyalitas · **Emit:** `order.updated`

Memasang pelanggan pada pesanan dan/atau menukar poin sebagai potongan, sebelum uang diterima.

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `phone` | string | ya | Dinormalisasi; nomor baru membuat `Customer` |
| `redeemPoints` | integer | tidak | Bawaan `0`; `0` berarti hanya memasang pelanggan |

```http
POST /api/orders/418/loyalty
{ "phone": "+62 812-3456-7890", "redeemPoints": 5 }
```

**200 OK**

```json
{
  "customer": { "id": 7, "name": null, "phone": "081234567890", "points": 12, "createdAt": "2026-11-20T04:00:00.000Z" },
  "order": {
    "id": 418, "subtotal": 54000, "deliveryFee": 0,
    "pointsRedeemed": 5, "pointsDiscount": 500,
    "total": 53500, "paidAmount": 0, "paid": false
  }
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nomor telepon tidak valid |
| 400 | `INSUFFICIENT_POINTS` | `redeemPoints` > saldo |
| 400 | `POINTS_EXCEED_LIMIT` | Potongan melebihi `maxRedeemPercent` dari subtotal |
| 404 | `FEATURE_DISABLED` | Fitur loyalitas mati |
| 404 | `NOT_FOUND` | Pesanan tidak ada |
| 409 | `ORDER_LOCKED` | Pesanan sudah dibayar atau sudah `COMPLETED`/`CANCELLED` |

**Aturan:**

- Batas penukaran: `maxPoints = floor(subtotal × maxRedeemPercent / 100 / pointValue)`. `redeemPoints` di atas itu → `400 POINTS_EXCEED_LIMIT`.
- Penukaran menulis satu entri negatif `REDEEM:<code>` sebesar `−redeemPoints`; saldo pelanggan langsung berkurang.
- Memanggil ulang menormalkan keadaan: penukaran sebelumnya dibalik (`REVERSAL:<code>`), lalu penukaran baru diterapkan. Hasil akhirnya deterministik.
- `redeemPoints = 0` hanya memasang pelanggan; poin didapat saat pesanan menjadi lunas (§7.4.6).
- `total` dihitung ulang dan tidak boleh negatif; potongan dibatasi subtotal.
- Setelah `paid = true`, endpoint ini menolak (`ORDER_LOCKED`), sehingga poin tidak dapat ditukar setelah uang diterima.

### 7.5 Meja

#### 7.5.1 `GET /api/tables`

**Peran:** `CASHIER`, `OWNER` · **Fitur:** Manajemen Meja

| Query | Tipe | Bawaan | Keterangan |
|---|---|---|---|
| `occupied` | boolean | — | Filter status turunan |

**200 OK**

```json
{
  "data": [
    { "id": 3, "number": 3, "seats": 2, "qrToken": "1a2b…", "qrUrl": "https://kafe-senja.example/t/1a2b…", "occupied": false, "openOrders": 0 },
    { "id": 4, "number": 4, "seats": 4, "qrToken": "9f2c…", "qrUrl": "https://kafe-senja.example/t/9f2c…", "occupied": true, "openOrders": 2 }
  ]
}
```

**Aturan:**

- `occupied = openOrders > 0`, dengan pesanan terbuka = status `NEW`, `PREPARING`, atau `READY` (FR-TBL-02).
- Diurutkan `number ASC`; maksimum 30 meja, tanpa paginasi.
- `qrToken` dan `qrUrl` selalu ada, tetapi hanya berguna bila fitur Pesan Mandiri QR aktif.
- Bila fitur mati, route tidak ada → `404 FEATURE_DISABLED`.

#### 7.5.2 `POST /api/tables`

**Peran:** `OWNER` · **Fitur:** Manajemen Meja

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `number` | integer | ya | `1–999`, unik |
| `seats` | integer | ya | `1–20` |

**201 Created**

```json
{ "id": 5, "number": 5, "seats": 4, "qrToken": "c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9", "qrUrl": "https://kafe-senja.example/t/c4d5…", "occupied": false, "openOrders": 0 }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nomor/kursi di luar batas |
| 409 | `CONFLICT` | Nomor meja sudah dipakai |

**Aturan:** `qrToken` dibuat server (128 bit). Gambar QR dirender klien dari `qrUrl`; tidak ada endpoint gambar.

#### 7.5.3 `PATCH /api/tables/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Manajemen Meja

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `number` | integer | tidak | Unik |
| `seats` | integer | tidak | `1–20` |

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nilai tidak valid |
| 404 | `NOT_FOUND` | Meja tidak ada |
| 409 | `CONFLICT` | Nomor baru sudah dipakai meja lain |

**Aturan:** mengubah nomor tidak mengubah `qrToken`; pesanan lama tetap terhubung ke meja yang sama.

#### 7.5.4 `DELETE /api/tables/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Manajemen Meja

```
204 No Content
```

| Status | Kode | Kapan |
|---|---|---|
| 404 | `NOT_FOUND` | Meja tidak ada |
| 409 | `TABLE_IN_USE` | Ada pesanan terbuka di meja itu |

**Aturan:** meja dihapus permanen. Riwayat pesanan menyimpan nomor meja sebagai bagian dari data pesanan sehingga laporan lama tetap terbaca.

#### 7.5.5 `POST /api/tables/{id}/qr-token/rotate` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Pesan Mandiri QR

**200 OK**

```json
{ "id": 4, "number": 4, "qrToken": "8e7d6c5b4a39281706f5e4d3c2b1a09f", "qrUrl": "https://kafe-senja.example/t/8e7d…" }
```

| Status | Kode | Kapan |
|---|---|---|
| 404 | `NOT_FOUND` | Meja tidak ada |
| 404 | `FEATURE_DISABLED` | Fitur Pesan Mandiri QR tidak aktif |

**Aturan:** token lama langsung tidak berlaku; QR yang sudah dicetak harus diganti. Pesanan yang sedang berjalan tidak terpengaruh. Dipakai bila QR bocor (R1 arsitektur).

### 7.6 Halaman publik (Pesan Mandiri QR)

Kedua endpoint di bawah tidak memakai sesi dan tidak menerima `tableId` dari klien. Identitas meja **hanya** berasal dari `{token}`.

#### 7.6.1 `GET /api/public/tables/{token}/menu`

**Peran:** Publik · **Fitur:** Pesan Mandiri QR · **Rate limit:** 120/menit per token

**200 OK**

```json
{
  "outlet": { "name": "Kafe Senja" },
  "table": { "number": 4 },
  "locale": "id",
  "currency": "IDR",
  "categories": [ { "id": 2, "name": "Makanan", "sortOrder": 20 } ],
  "items": [
    {
      "id": 12, "name": "Nasi Goreng", "price": 25000, "description": "Nasi goreng kampung",
      "photoUrl": null, "soldOut": false, "categoryId": 2,
      "optionGroups": [ { "id": 5, "name": "Level pedas", "multiChoice": false, "required": true, "choices": [ { "id": 31, "name": "Level 3", "priceDelta": 2000 } ] } ]
    }
  ]
}
```

| Status | Kode | Kapan |
|---|---|---|
| 404 | `INVALID_QR_TOKEN` | Token tidak dikenal |
| 404 | `FEATURE_DISABLED` | Fitur tidak aktif |
| 429 | `RATE_LIMITED` | Melebihi batas |

**Aturan:**

- Tidak memuat harga pokok, data staf, pesanan lain, atau pengaturan pembayaran.
- `categories` hanya dikirim bila fitur kategori aktif; `optionGroups` selalu ada (boleh `[]`).
- Item `soldOut` tetap dikirim agar pelanggan melihatnya sebagai habis, tetapi tidak bisa dipesan.
- Token tidak dapat dipakai untuk membaca meja lain; tidak ada parameter yang bisa mengubah cakupan.

#### 7.6.2 `POST /api/public/tables/{token}/orders`

**Peran:** Publik · **Fitur:** Pesan Mandiri QR · **Header:** `Idempotency-Key` wajib · **Rate limit:** 30/menit per token · **Emit:** `order.created`

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `items` | array | ya | 1–20 entri |
| `items[].menuItemId` | integer | ya | Harus tersedia |
| `items[].quantity` | integer | ya | `1–99` |
| `items[].optionChoiceIds` | integer[] | tidak | |
| `items[].note` | string(140) | tidak | |

```http
POST /api/public/tables/9f2c1a7b4e6d8c0f3b5a7d9e1c2b4a6f/orders
Idempotency-Key: 7d2e9c1b-4a3f-4e8d-9b2c-1f0a3d5e7c92

{ "items": [ { "menuItemId": 12, "quantity": 1, "optionChoiceIds": [31] } ] }
```

**201 Created**

```json
{
  "id": 502,
  "code": "A-025",
  "status": "NEW",
  "total": 27000,
  "items": [ { "name": "Nasi Goreng", "quantity": 1, "unitPrice": 27000, "lineTotal": 27000, "note": null, "options": [ { "name": "Level 3", "priceDelta": 2000 } ] } ]
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` / `VALIDATION_ERROR` | Header hilang, body salah |
| 400 | `ORDER_ITEMS_EMPTY` / `OPTION_REQUIRED` / `OPTION_CHOICE_INVALID` | |
| 404 | `INVALID_QR_TOKEN` | Token tidak dikenal |
| 409 | `MENU_ITEM_UNAVAILABLE` | Item habis |
| 429 | `RATE_LIMITED` | Melebihi batas |

**Aturan:**

- Pesanan selalu `channel = DINE_IN`, `origin = SELF_ORDER`, `status = NEW`, terhubung ke meja dari token (FR-QR-02, NFR-07).
- Klien tidak mengirim `channel`, `tableId`, `total`, atau `code`.
- Respons adalah proyeksi publik: tanpa id staf, tanpa data pelanggan lain, tanpa daftar pembayaran.
- Kasir melihat pesanan ini dengan `origin = "SELF_ORDER"` (FR-QR-03) dan dapat membatalkannya selama `NEW`.
- Pelanggan tidak membayar lewat halaman ini.

### 7.7 Pelanggan

#### 7.7.1 `GET /api/customers?phone=`

**Peran:** `CASHIER` · **Fitur:** Poin Loyalitas

| Query | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `phone` | string | ya | Dinormalisasi sebelum pencarian |

**200 OK**

```json
{
  "id": 7, "name": null, "phone": "081234567890", "points": 12,
  "createdAt": "2026-11-20T04:00:00.000Z",
  "recentEntries": [
    { "id": 34, "points": 3, "reason": "EARN:A-023", "orderId": 418, "createdAt": "2026-12-12T03:21:00.000Z" }
  ]
}
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Nomor tidak valid |
| 404 | `CUSTOMER_NOT_FOUND` | Nomor belum terdaftar (bukan error fatal) |
| 404 | `FEATURE_DISABLED` | Fitur loyalitas mati |

**Aturan:** `recentEntries` maksimum 20, urut terbaru. Pelanggan baru **tidak** dibuat di sini; pembuatan terjadi pada `POST /api/orders/{id}/loyalty`.

### 7.8 Laporan

#### 7.8.1 `GET /api/reports/sales`

**Peran:** `OWNER` · **Fitur:** Inti

| Query | Tipe | Bawaan | Keterangan |
|---|---|---|---|
| `from` | tanggal | hari ini | |
| `to` | tanggal | hari ini | Inklusif |

```http
GET /api/reports/sales?from=2026-12-01&to=2026-12-12
```

Respons: `SalesReport` (§6.10).

| Status | Kode | Kapan |
|---|---|---|
| 400 | `INVALID_DATE_RANGE` / `VALIDATION_ERROR` | Tanggal salah atau rentang terlalu panjang |

**Aturan:**

- Pesanan `CANCELLED` tidak dihitung (FR-REP-01), termasuk pembayarannya.
- `byMethod` menjumlahkan `payment.amount` dari pesanan yang dihitung.
- `topItems` dihitung dari `OrderItem.quantity` dan `lineTotal` (snapshot), bukan harga menu saat ini.
- `revenue` memakai `Order.total`, sehingga potongan poin mengurangi pendapatan.
- Perhitungan memakai batas hari di zona outlet.

#### 7.8.2 `GET /api/reports/orders.csv`

**Peran:** `OWNER` · **Fitur:** Ekspor CSV

| Query | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `from` | tanggal | ya | |
| `to` | tanggal | ya | Inklusif, ≤ 366 hari |

```http
GET /api/reports/orders.csv?from=2026-12-01&to=2026-12-12
Accept: text/csv
```

```
200 OK
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="warungku-orders-2026-12-01_2026-12-12.csv"
```

**Aturan:**

- Satu baris per item pesanan; pesanan `CANCELLED` tidak diekspor (FR-REP-03).
- Kolom dan urutannya tetap, dijelaskan di §9.
- Berkas diawali BOM UTF-8 agar terbuka benar di Excel.
- Respons dialirkan (streaming), bukan dibangun seluruhnya di memori.

| Status | Kode | Kapan |
|---|---|---|
| 400 | `INVALID_DATE_RANGE` | Rentang salah |
| 404 | `FEATURE_DISABLED` | Ekspor CSV tidak dipilih produk |

### 7.9 Pengguna dan akses

#### 7.9.1 `GET /api/users`

**Peran:** `OWNER` · **Fitur:** Inti

**200 OK**

```json
{ "data": [ { "id": 3, "name": "Sari", "email": "sari@warung.id", "roles": ["OWNER"], "active": true, "createdAt": "2026-11-01T02:00:00.000Z" } ] }
```

**Aturan:** hanya akun staf; pelanggan tidak pernah muncul di sini. Maksimum 20 akun.

#### 7.9.2 `POST /api/users`

**Peran:** `OWNER` · **Fitur:** Inti

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | ya | |
| `email` | string(120) | ya | Unik, disimpan huruf kecil |
| `password` | string(72) | ya | 8–72 karakter, di-hash argon2id |
| `roles` | `Role[]` | ya | 1–3 peran unik |

**201 Created**

```json
{ "id": 8, "name": "Dewi", "email": "dewi@warung.id", "roles": ["CASHIER"], "active": true, "createdAt": "2026-12-12T04:00:00.000Z" }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Field tidak valid, peran kosong/duplikat |
| 409 | `EMAIL_TAKEN` | Email sudah dipakai |

**Aturan:** kata sandi tidak pernah dikembalikan, termasuk hash. Akun baru langsung aktif.

#### 7.9.3 `PATCH /api/users/{id}` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Inti

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | tidak | |
| `email` | string(120) | tidak | Unik |
| `password` | string(72) | tidak | Reset oleh pemilik |
| `roles` | `Role[]` | tidak | Minimal satu |
| `active` | boolean | tidak | `false` memutus semua sesi |

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Field tidak valid |
| 404 | `NOT_FOUND` | Staf tidak ada |
| 409 | `EMAIL_TAKEN` | Email baru sudah dipakai |
| 409 | `LAST_OWNER_REQUIRED` | Menonaktifkan atau mencabut peran pemilik terakhir |

**Aturan:**

- Reset kata sandi oleh pemilik memutus semua sesi staf tersebut.
- Menonaktifkan diri sendiri diizinkan hanya bila masih ada `OWNER` aktif lain.
- Tidak ada `DELETE /api/users`; akun dinonaktifkan agar jejak audit tetap utuh (FR-USR-01).

### 7.10 Outlet dan pengaturan

#### 7.10.1 `PATCH /api/outlet` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Inti

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `name` | string(80) | tidak | |
| `address` | string(200) \| null | tidak | |
| `qrisImage` | string \| null | tidak | Data URI PNG/JPEG, ≤ 512 KB setelah decode |
| `bankAccount` | string(120) \| null | tidak | Teks bebas |

**200 OK**

```json
{ "id": 1, "name": "Kafe Senja", "address": "Jl. Kaliurang No. 10", "qrisImage": "data:image/png;base64,…", "bankAccount": "BCA 1234567890 a.n. Kafe Senja", "timezone": "Asia/Jakarta", "updatedAt": "2026-12-12T04:10:00.000Z" }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Format gambar salah atau terlalu besar |
| 413 | `PAYLOAD_TOO_LARGE` | Body > 1 MB |

**Aturan:** perubahan langsung tercermin pada `GET /api/config` di sesi berikutnya; layar kasir memuat ulang config setelah menerima `204`/`200`. `qrisImage` hanya ditampilkan bila metode QRIS aktif, `bankAccount` hanya bila transfer aktif.

#### 7.10.2 `PATCH /api/settings/loyalty` `[perluasan]`

**Peran:** `OWNER` · **Fitur:** Poin Loyalitas

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `rupiahPerPoint` | integer | tidak | `1000–100000`; jumlah rupiah per 1 poin |
| `pointValue` | integer | tidak | `1–1000`; rupiah saat poin ditukar |
| `maxRedeemPercent` | integer | tidak | `1–50` |

**200 OK**

```json
{ "loyalty": { "rupiahPerPoint": 10000, "pointValue": 100, "maxRedeemPercent": 50 } }
```

| Status | Kode | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Di luar batas |
| 404 | `FEATURE_DISABLED` | Fitur loyalitas mati |

**Aturan:** nilai baru berlaku untuk perolehan dan penukaran **berikutnya**; pesanan yang sudah tercatat tidak dihitung ulang. `maxRedeemPercent` di atas 50 ditolak karena SRS menetapkan batas 50%.

### 7.11 Pembaruan langsung (SSE)

#### 7.11.1 `GET /api/events`

**Peran:** Semua staf · **Fitur:** Inti

| Header permintaan | Keterangan |
|---|---|
| `Accept: text/event-stream` | |
| `Last-Event-ID` | Opsional; mengirim ulang event setelah nomor itu |
| `Cookie: sid` | Wajib |

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
X-Accel-Buffering: no
Connection: keep-alive

retry: 3000

id: 42
event: order.created
data: {"orderId":501,"code":"A-024","status":"NEW","channel":"TAKEAWAY","origin":"STAFF","tableNumber":null,"total":47000,"at":"2026-12-12T03:15:00.000Z"}

id: 43
event: heartbeat
data: {"at":"2026-12-12T03:15:20.000Z"}
```

**Katalog event:**

| `event` | `data` | Kapan |
|---|---|---|
| `order.created` | `orderId`, `code`, `status`, `channel`, `origin`, `tableNumber`, `total`, `at` | Pesanan baru (staf atau QR) |
| `order.updated` | `orderId`, `code`, `status`, `total`, `changed[]`, `at` | Item atau loyalitas berubah |
| `order.status_changed` | `orderId`, `code`, `from`, `to`, `at` | Transisi status |
| `payment.recorded` | `orderId`, `code`, `paymentId`, `method`, `amount`, `paid`, `at` | Pembayaran dicatat |
| `table.changed` | `tableId`, `number`, `occupied`, `at` | Okupansi meja berubah |
| `heartbeat` | `at` | Setiap 20 detik tanpa event lain |

| Status | Kode | Kapan |
|---|---|---|
| 401 | `UNAUTHENTICATED` / `SESSION_EXPIRED` | Tidak ada sesi valid |
| 429 | `RATE_LIMITED` | Lebih dari 3 koneksi bersamaan per staf |

**Aturan:**

- `id` adalah bilangan bulat monoton per proses; klien menyimpannya dan mengirim `Last-Event-ID` saat menyambung ulang.
- Server menyimpan 200 event terakhir; bila `Last-Event-ID` lebih tua dari buffer, server mengirim event `resync` (data `{ "reason": "buffer_overrun" }`) dan klien wajib memuat ulang daftar lewat REST.
- Event hanya membawa data ringkas. Klien **wajib** mengambil detail lewat REST agar tidak ada dua kebenaran.
- Jaminan *at-least-once* dan tanpa urutan global; penanganan klien harus idempoten (invalidasi cache).
- Respons tidak boleh dikompresi dan tidak boleh di-buffer proxy.

### 7.12 Kesehatan

#### 7.12.1 `GET /healthz`

**Peran:** Publik · **Di luar `/api`**

**200 OK**

```json
{ "status": "ok", "uptimeSeconds": 3612 }
```

**Aturan:** hanya memeriksa proses hidup; tidak menyentuh database. Dipakai liveness probe.

#### 7.12.2 `GET /readyz`

**Peran:** Publik · **Di luar `/api`**

**200 OK**

```json
{ "status": "ready", "checks": { "database": "ok", "config": "ok" } }
```

**503 Service Unavailable**

```json
{ "status": "not_ready", "checks": { "database": "fail", "config": "ok" } }
```

**Aturan:** memeriksa koneksi database (`SELECT 1`) dan validitas konfigurasi yang sudah dimuat saat boot. Dipakai readiness probe; kegagalan mengeluarkan instans dari load balancer.

---

## 8. Aturan lintas-endpoint

Aturan di bagian ini ditegakkan server dan tidak boleh diduplikasi sebagai logika otoritatif di klien. Klien hanya menampilkan pratinjau.

### 8.1 Transisi status pesanan

```mermaid
stateDiagram-v2
    [*] --> NEW
    NEW --> PREPARING : dapur mulai / bayar dulu (PAY_FIRST)
    PREPARING --> READY : selesai disiapkan
    READY --> COMPLETED : wajib lunas
    NEW --> CANCELLED : alasan wajib
    PREPARING --> CANCELLED : alasan wajib
    COMPLETED --> [*]
    CANCELLED --> [*]
```

| Dari | Ke | Peran | Syarat tambahan | Kegagalan |
|---|---|---|---|---|
| `NEW` | `PREPARING` | `CASHIER`, `KITCHEN` | `PAY_FIRST`: `paid = true` | `409 ORDER_NOT_PAID` |
| `PREPARING` | `READY` | `CASHIER`, `KITCHEN` | — | — |
| `READY` | `COMPLETED` | `CASHIER` | `paid = true` | `409 ORDER_NOT_PAID` |
| `NEW` | `CANCELLED` | `CASHIER` | `cancelReason` wajib; belum lunas | `409 ORDER_PAID_CANNOT_CANCEL` |
| `PREPARING` | `CANCELLED` | `CASHIER` | `cancelReason` wajib; belum lunas | `409 ORDER_PAID_CANNOT_CANCEL` |
| lainnya | — | — | — | `409 ORDER_STATUS_INVALID` |

Catatan:

- `KITCHEN` hanya boleh `PREPARING → READY`; permintaan lain ditolak `403 FORBIDDEN`, bukan `409`.
- `READY → CANCELLED` tidak diizinkan (SRS hanya menyebut pembatalan dari Baru atau Disiapkan).
- Transisi ke status saat ini sendiri (`NEW → NEW`) ditolak `409 ORDER_STATUS_INVALID`.
- Pesanan `CANCELLED` bersifat final; pembayaran tidak dapat dicatat dan item tidak dapat diubah.

### 8.2 Matriks waktu bayar

| Produk | `NEW → PREPARING` | `READY → COMPLETED` |
|---|---|---|
| `PAY_FIRST` | wajib lunas | wajib lunas |
| `PAY_LATER` | boleh belum lunas | wajib lunas |

`COMPLETED ⇒ lunas` adalah aturan universal. Yang bervariasi hanya apakah dapur boleh mulai sebelum uang masuk (FR-PAY-05, FR-PAY-06).

Daftar pesanan belum bayar untuk produk `PAY_LATER`:

```
GET /api/orders?paid=false&status=NEW,PREPARING,READY
```

### 8.3 Perhitungan total dan status lunas

```
subtotal        = Σ (item.quantity × item.unitPrice)
pointsDiscount  = order.pointsRedeemed × loyalty.pointValue
deliveryFee     = order.delivery?.fee ?? 0
total           = subtotal + deliveryFee − pointsDiscount
paidAmount      = Σ payment.amount
paid            = paidAmount ≥ total
```

Batasan:

- `0 ≤ pointsDiscount ≤ floor(subtotal × maxRedeemPercent / 100)`
- `total ≥ 0`; bila perhitungan menghasilkan negatif, `pointsDiscount` diturunkan sampai `total = 0`.
- Semua nilai integer; tidak ada pembulatan selain `floor` pada batas poin.
- `total` dibekukan saat pesanan `COMPLETED`; perubahan harga menu atau pengaturan poin tidak menghitung ulang pesanan lama.

### 8.4 Kode pesanan dan hari operasional

- Format `A-NNN`, satu huruf dan tiga digit, kembali ke `001` setiap hari operasional.
- Huruf `A` dipakai untuk semua kanal (asumsi, lihat §11 Q2).
- Nomor diambil dari counter atomik `(day)`; dua kasir tidak mungkin memperoleh kode sama.
- `day` dihitung di zona outlet (`Asia/Jakarta` bawaan), bukan UTC.
- `GET /api/orders?q=A-023` mencari kode pada hari mana pun; bila ada lebih dari satu, yang terbaru lebih dulu.

### 8.5 Okupansi meja

- Meja **Terisi** bila memiliki pesanan dengan status `NEW`, `PREPARING`, atau `READY`.
- Meja **Kosong** bila semua pesanannya `COMPLETED` atau `CANCELLED`, atau tidak punya pesanan.
- Tidak ada endpoint untuk mengubah status meja secara manual.
- Beberapa pesanan terbuka pada satu meja dijumlahkan pada `openOrders`.

### 8.6 Field wajib per kanal

| Kanal | Wajib | Dilarang | Catatan |
|---|---|---|---|
| `DINE_IN` | `tableId` | `delivery` | Membutuhkan fitur Manajemen Meja (C1) |
| `TAKEAWAY` | `customerName` | `tableId`, `delivery` | Nama dipakai untuk memanggil pesanan |
| `DELIVERY` | `delivery.recipientName`, `delivery.phone`, `delivery.address`, `delivery.fee` | `tableId` | `fee` masuk ke total |

Field terlarang yang tetap dikirim → `400 VALIDATION_ERROR`, bukan diabaikan diam-diam.

### 8.7 Perhitungan poin

| Operasi | Rumus | Kapan |
|---|---|---|
| Perolehan | `floor(total / rupiahPerPoint)` | Saat pesanan menjadi lunas, satu kali |
| Batas tukar | `floor(subtotal × maxRedeemPercent / 100 / pointValue)` | Saat `POST /loyalty` |
| Potongan | `redeemPoints × pointValue` | Saat `POST /loyalty` |

Contoh dengan nilai bawaan (`rupiahPerPoint = 10000`, `pointValue = 100`, `maxRedeemPercent = 50`):

| Langkah | Nilai |
|---|---|
| Subtotal pesanan | `54000` |
| Pelanggan menukar 5 poin | `5 × 100 = 500` |
| Batas tukar | `floor(54000 × 50 / 100 / 100) = 270` poin (jauh di atas 5) |
| Total setelah potongan | `54000 − 500 = 53500` |
| Poin didapat setelah lunas | `floor(53500 / 10000) = 5` |

Saldo akhir = saldo awal `−5 +5`. `Customer.points` selalu sama dengan jumlah seluruh `PointEntry`.

### 8.8 Siklus idempotency

```mermaid
sequenceDiagram
    participant K as Klien
    participant S as Server
    K->>S: POST /api/orders + Idempotency-Key K1
    S->>S: key belum ada → proses
    S-->>K: 201 {id:501, code:"A-024"}
    Note over K: koneksi putus sebelum respons diterima
    K->>S: POST /api/orders + Idempotency-Key K1 (body sama)
    S->>S: key ada, hash sama → ambil respons tersimpan
    S-->>K: 201 (sama) + Idempotent-Replay: true
```

Bila body berubah tetapi key sama → `409 CONFLICT`. Klien harus membuat key baru hanya untuk pesanan baru.

---

## 9. Kontrak CSV

### 9.1 Kolom

Urutan kolom tetap; menambah kolom di akhir diizinkan, mengubah urutan tidak.

| # | Kolom | Isi |
|---|---|---|
| 1 | `order_code` | `A-023` |
| 2 | `order_day` | `2026-12-12` |
| 3 | `order_time` | `10:15:00` di zona outlet |
| 4 | `channel` | `DINE_IN`, `TAKEAWAY`, `DELIVERY` |
| 5 | `origin` | `STAFF`, `SELF_ORDER` |
| 6 | `status` | `COMPLETED`, `READY`, dst. |
| 7 | `order_subtotal` | integer rupiah |
| 8 | `delivery_fee` | integer, `0` bila bukan antar |
| 9 | `points_discount` | integer, `0` bila tanpa poin |
| 10 | `order_total` | integer |
| 11 | `payment_methods` | `CASH:20000\|QRIS:17000`; kosong bila belum bayar |
| 12 | `item_name` | salinan nama saat dipesan |
| 13 | `option_summary` | `Level 3 (+2000); Extra telur (+3000)` |
| 14 | `quantity` | integer |
| 15 | `unit_price` | integer |
| 16 | `line_total` | integer |
| 17 | `item_note` | teks atau kosong |
| 18 | `recipient_name` | hanya `DELIVERY` |
| 19 | `recipient_phone` | hanya `DELIVERY` |
| 20 | `delivery_address` | hanya `DELIVERY` |
| 21 | `payment_status` | `PAID` / `UNPAID` |

### 9.2 Aturan format

- Encoding UTF-8 dengan BOM (`EF BB BF`) di awal berkas.
- Pemisah koma; akhir baris `CRLF`.
- Field yang memuat koma, tanda kutip, atau baris baru dibungkus tanda kutip ganda; tanda kutip di dalam digandakan (RFC 4180).
- Angka ditulis tanpa pemisah ribuan dan tanpa simbol mata uang.
- Satu pesanan dengan 3 item menghasilkan 3 baris dengan `order_code`, `order_total`, dan kolom pesanan lain yang sama.
- Pesanan `CANCELLED` tidak diekspor.
- Nama berkas: `warungku-orders-<from>_<to>.csv`.

### 9.3 Contoh

```
order_code,order_day,order_time,channel,origin,status,order_subtotal,delivery_fee,points_discount,order_total,payment_methods,item_name,option_summary,quantity,unit_price,line_total,item_note,recipient_name,recipient_phone,delivery_address,payment_status
A-023,2026-12-12,10:15:00,DINE_IN,STAFF,COMPLETED,54000,0,500,53500,CASH:53500,Nasi Goreng,Level 3 (+2000),2,27000,54000,,,,,PAID
A-024,2026-12-12,10:40:00,DELIVERY,SELF_ORDER,NEW,27000,8000,0,35000,,Nasi Goreng,,1,27000,27000,tanpa bawang,Budi,081234567890,"Jl. Melati 3, Sleman",UNPAID
```

Baris kedua menunjukkan dua hal: field kosong ditulis sebagai field kosong (dua koma berurutan), dan alamat yang memuat koma dibungkus tanda kutip ganda.

---

## 10. Keterlacakan

### 10.1 Kebutuhan fungsional → endpoint

| FR | Endpoint utama |
|---|---|
| FR-MENU-01 | `POST`, `PATCH`, `DELETE /api/menu-items` |
| FR-MENU-02 | `PATCH /api/menu-items/{id}` (`soldOut`), `POST /api/orders` (penolakan item habis) |
| FR-MENU-03 | `GET`, `POST`, `PATCH`, `DELETE /api/categories` |
| FR-MENU-04 | `GET`, `POST /api/menu-items/{id}/option-groups`, `PATCH`, `DELETE /api/option-groups/{id}` |
| FR-ORD-01 | `POST /api/orders`, `GET /api/menu-items` |
| FR-ORD-02 | `POST /api/orders` (pembuatan `code`) |
| FR-ORD-03 | `POST /api/orders/{id}/status` |
| FR-ORD-04 | `PATCH /api/orders/{id}` |
| FR-ORD-05 | `POST /api/orders` (`DINE_IN`, `tableId`) |
| FR-ORD-06 | `POST /api/orders` (`TAKEAWAY`, `customerName`) |
| FR-ORD-07 | `POST /api/orders` (`DELIVERY`, `delivery`, `fee`) |
| FR-TBL-01 | `GET`, `POST`, `PATCH`, `DELETE /api/tables` |
| FR-TBL-02 | `GET /api/tables` (`occupied`, `openOrders`) |
| FR-QR-01 | `POST /api/tables`, `POST /api/tables/{id}/qr-token/rotate`, `GET /api/config` |
| FR-QR-02 | `GET /api/public/tables/{token}/menu`, `POST /api/public/tables/{token}/orders` |
| FR-QR-03 | `GET /api/orders?origin=SELF_ORDER`, `POST /api/orders/{id}/status`, `GET /api/events` |
| FR-KDS-01 | `GET /api/orders?status=NEW,PREPARING`, `GET /api/events` |
| FR-KDS-02 | `POST /api/orders/{id}/status`, `GET /api/events` |
| FR-PAY-01 | `POST /api/orders/{id}/payments` |
| FR-PAY-02 | `POST /api/orders/{id}/payments` (`cashReceived`, `change`) |
| FR-PAY-03 | `GET /api/config` (`outlet.qrisImage`), `POST /api/orders/{id}/payments` |
| FR-PAY-04 | `GET /api/config` (`outlet.bankAccount`), `POST /api/orders/{id}/payments` (`senderName`) |
| FR-PAY-05 | `POST /api/orders/{id}/status` (syarat `paid`), `POST /api/orders/{id}/payments` |
| FR-PAY-06 | `GET /api/orders?paid=false`, `POST /api/orders/{id}/status` |
| FR-PAY-07 | `GET /api/orders/{id}` (struk dirender klien dari data pesanan) |
| FR-LOY-01 | `POST /api/orders/{id}/loyalty` |
| FR-LOY-02 | `POST /api/orders/{id}/payments` (perolehan), `PATCH /api/settings/loyalty` |
| FR-LOY-03 | `POST /api/orders/{id}/loyalty`, `PATCH /api/settings/loyalty` |
| FR-REP-01 | `GET /api/reports/sales` |
| FR-REP-02 | `GET /api/reports/sales?from=&to=` |
| FR-REP-03 | `GET /api/reports/orders.csv` |
| FR-USR-01 | `GET`, `POST`, `PATCH /api/users` |
| FR-USR-02 | Semua endpoint (RBAC §4) + `POST /api/auth/login` |
| FR-CFG-01 | Validasi saat boot (di luar API); `GET /api/config` |
| FR-CFG-02 | `404 FEATURE_DISABLED`; `GET /api/config` (`features`, `screens`) |
| FR-CFG-03 | `GET /api/config` (`locale`); pesan error terlokalisasi |

### 10.2 Fitur → endpoint

| Fitur | Endpoint yang hidup hanya bila aktif |
|---|---|
| Kategori Menu | `/api/categories/*` |
| Opsi Item | `/api/menu-items/{id}/option-groups`, `/api/option-groups/{id}` |
| Manajemen Meja | `/api/tables/*` |
| Pesan Mandiri QR | `/api/public/tables/{token}/*`, `/api/tables/{id}/qr-token/rotate` |
| Layar Dapur | Tidak ada route khusus; memakai `/api/orders` dan `/api/events` |
| Poin Loyalitas | `/api/orders/{id}/loyalty`, `/api/customers`, `/api/settings/loyalty` |
| Ekspor CSV | `/api/reports/orders.csv` |
| Kanal, metode bayar, waktu bayar | Tidak menambah route; mengubah validasi `POST /api/orders`, `POST /payments`, `POST /status` |

### 10.3 NFR → bukti kontrak

| NFR | Bukti di dokumen ini |
|---|---|
| NFR-02 | §7.11 event `order.status_changed` ≤ 5 detik |
| NFR-05 | §2.6 idempotency, §7.4.2, §7.6.2 |
| NFR-06 | §3 cookie, sesi 12 jam, logout, rotasi saat nonaktif |
| NFR-07 | §7.6 tanpa `tableId` dari klien; token meja terbatas |
| NFR-08 | P1–P2, §8.3 semua perhitungan di server |
| NFR-09 | §4.4, §10.2 route dimatikan per fitur |
| NFR-12 | `locale` di §6.1; `message` error terlokalisasi |

---

## 11. Celah dan pertanyaan terbuka

Dua butir sudah diputuskan saat arsitektur ditulis dan tetap dicantumkan agar jejaknya jelas: **Q3** diterapkan sebagai penyimpangan kecil (KITCHEN boleh membaca `NEW,PREPARING`), dan **Q4** diputuskan pada `ARCHITECTURE.md` D11 (`Order.origin` menjadi kolom). Sisanya masih terbuka dan tidak menghambat implementasi iterasi 1–8.

| ID | Isu | Dampak | Usulan |
|---|---|---|---|
| Q1 | SRS tidak mendefinisikan refund; pembayaran yang sudah tercatat tidak bisa ditarik | Pesanan lunas tidak dapat dibatalkan (`409 ORDER_PAID_CANNOT_CANCEL`) | Untuk tutorial: batalkan lewat koreksi manual di luar sistem, atau tambahkan `POST /payments/{id}/refund` pada iterasi berikutnya |
| Q2 | Huruf pada `A-023` tidak dijelaskan SRS | Bila huruf menyandi kanal, counter harus per `(day, prefix)` | Asumsi satu huruf untuk semua kanal; perlu konfirmasi product owner |
| Q3 | `GET /api/orders` hanya untuk Kasir di SRS §7.2, tetapi KDS butuh daftar | KDS tidak dapat memuat data awal | Diberlakukan `KITCHEN` dengan status `NEW,PREPARING`; dicatat sebagai penyimpangan |
| Q4 | `Order.origin` tidak ada di model domain SRS | FR-QR-03 "tanda khusus" tidak punya data | Tambah kolom `origin` (`STAFF`/`SELF_ORDER`) pada `Order` |
| Q5 | Dua kasir dapat menyunting pesanan `NEW` yang sama | Perubahan terakhir menang, tanpa deteksi konflik | Untuk skala 1–2 kasir dianggap cukup; bila perlu, tambahkan `If-Match` berbasis `updatedAt` |
| Q6 | Struk digital (FR-PAY-07) | Tidak ada endpoint struk | Dirender klien dari `GET /api/orders/{id}`; tidak perlu endpoint baru |
| Q7 | Retensi data | Daftar pesanan dan CSV tumbuh tanpa batas | Simpan ≥ 1 tahun; arsip di luar cakupan API ini |
| Q8 | Pesanan pelanggan QR tanpa nama | Kasir sulit memanggil pelanggan | Nama meja pada papan pesanan sudah cukup; nama opsional tidak diminta agar alur cepat |
| Q9 | `qrisImage` sebagai data URI memperbesar `GET /api/config` | Respons config bisa ~700 KB | Batas 512 KB; bila mengganggu, pindahkan ke endpoint gambar terpisah pada iterasi berikutnya |
| Q10 | Batas laju per `staffId` di belakang proxy | Semua staf terlihat satu IP | Kunci memakai `staffId`, bukan IP, kecuali login |

---

## 12. Lampiran: alur lengkap

Alur satu pesanan dari login sampai laporan, memakai produk P2 (Kafe Dine-in).

```mermaid
sequenceDiagram
    autonumber
    participant K as Kasir (SPA)
    participant A as API
    participant D as Postgres
    participant S as SSE

    K->>A: POST /api/auth/login
    A-->>K: 200 + cookie sid, csrf
    K->>A: GET /api/config
    A-->>K: 200 ProductConfig
    K->>A: GET /api/menu-items
    A-->>K: 200 daftar item + opsi
    K->>A: POST /api/orders (Idempotency-Key)
    A->>D: INSERT order, items, counter harian
    A-->>K: 201 { id, code: "A-024", total }
    A-->>S: order.created
    K->>A: POST /api/orders/501/loyalty { phone, redeemPoints }
    A->>D: upsert customer, point entry REDEEM
    A-->>K: 200 { total: 53500 }
    K->>A: POST /api/orders/501/payments { CASH, 53500, 60000 }
    A->>D: INSERT payment, point entry EARN
    A-->>K: 201 { change: 6500, paid: true }
    A-->>S: payment.recorded
    K->>A: POST /api/orders/501/status { to: "PREPARING" }
    A-->>K: 200 { status: "PREPARING" }
    K->>A: POST /api/orders/501/status { to: "READY" }
    K->>A: POST /api/orders/501/status { to: "COMPLETED" }
    A-->>K: 200 { status: "COMPLETED" }
    K->>A: GET /api/reports/sales?from=2026-12-12&to=2026-12-12
    A-->>K: 200 SalesReport
```

Catatan alur:

1. `GET /api/config` menentukan layar dan fitur; tanpa langkah ini klien tidak tahu apakah `/tables` atau `/kitchen` boleh didaftarkan.
2. Pesanan dibuat sebelum pelanggan dipasang; `POST /loyalty` menghitung ulang total, sehingga jumlah yang ditagih sudah final sebelum uang diterima.
3. Pembayaran memicu perolehan poin satu kali dan event `payment.recorded`.
4. Pada `PAY_LATER`, `NEW → PREPARING` boleh sebelum lunas; `COMPLETED` tetap menuntut lunas. Pada `PAY_FIRST`, memanggil `PREPARING` tanpa pembayaran akan gagal dengan `409 ORDER_NOT_PAID`.
5. Pesanan `COMPLETED` menghapus meja dari status terisi secara otomatis; klien cukup memuat ulang `GET /api/tables`.

---

*Dokumen ini adalah kontrak. Bila implementasi dan dokumen berbeda, salah satunya harus diperbaiki sebelum rilis; SRS tetap menjadi acuan kebutuhan, dan `docs/ARCHITECTURE.md` menjadi acuan keputusan internal.*
