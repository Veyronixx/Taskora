# Taskora

[English](./README.md)

![Dashboard hari ini](docs/dashboard.png)

![Cashflow](docs/finance.png)

*Screenshot memakai data contoh.*

Personal task management + finance tracker. Self-hosted, single-user (per deployment), dengan input cepat lewat iPhone Shortcut dan laporan keuangan otomatis ke Excel.

Untuk cara install, lihat [install.md](./install.md). Dokumen ini menjelaskan **apa aplikasinya dan bagaimana sistemnya bekerja**.

---

## Apa yang bisa dilakukan

- Catat transaksi income/expense per akun (Cash, Bank, e-wallet, dst)
- Kelola kategori transaksi
- Lihat dashboard finance (saldo, transaksi, filter)
- Task management terpisah dari finance (dashboard beda tab)
- Input transaksi cepat dari iPhone Shortcut, tanpa buka browser
- Notifikasi reminder & transaksi ke Telegram/Discord
- Export laporan keuangan bulanan ke Excel (KPI card, chart, breakdown kategori) — manual atau otomatis tiap tanggal 1
- Backup data otomatis bulanan ke Telegram

---

## Tech Stack

| Layer | Teknologi | Kenapa dipilih |
|---|---|---|
| Framework | Astro (Node adapter, SSR mode) | SSR dibutuhkan karena ada middleware auth per-request dan API routes server-side |
| UI interaktif | React (islands, bukan full SPA) | Cuma dashboard finance/task yang butuh interaktivitas tinggi; halaman lain tetap Astro murni (lebih ringan) |
| Styling | Tailwind CSS | Utility-first, konsisten dengan design token tanpa file CSS terpisah per komponen |
| State management | Zustand | Lebih ringan dari Redux untuk state client yang perlu di-sync ke server |
| Storage | File JSON per-user (`data/*.json`) | Skala kecil (personal/beberapa user) — hindari overhead setup database untuk kebutuhan ini |
| Auth | Session cookie custom (HMAC-signed) | Kebutuhan sederhana (password per user lewat undangan, allowlist email) — custom implementation lebih kecil attack surface-nya dibanding library auth besar untuk use-case sesederhana ini |
| Excel generation | `exceljs` | Library paling matang untuk generate `.xlsx` dari Node, support styling/formula/currency format |
| Chart rendering | `chartjs-node-canvas` | Chart.js API yang familiar, render server-side ke PNG tanpa perlu browser headless (lebih ringan dari Puppeteer) |
| Notifikasi & backup delivery | Telegram Bot API | Gratis, tanpa infra tambahan, native support kirim file lewat `sendDocument` |
| Deployment | VPS Linux + systemd + Nginx + Certbot | Full control, biaya rendah; systemd untuk process supervision (auto-restart), Nginx sebagai reverse proxy + TLS termination |

---

## Architecture / Data Flow

### Diagram sistem (high-level)

```
                          ┌─────────────────┐
                          │   Browser        │
                          │  (Dashboard UI)  │
                          └────────┬─────────┘
                                   │ HTTPS
┌──────────────────┐              │              ┌──────────────────┐
│  iPhone Shortcut   │──HTTPS─────┼─────────────▶│  Telegram Bot API │
│  (x-shortcut-token)│            │              │  (notify+backup)  │
└──────────────────┘              │              └────────▲─────────┘
                                   ▼                        │
                          ┌─────────────────┐               │
                          │      Nginx       │               │
                          │ (reverse proxy,  │               │
                          │  TLS termination)│               │
                          └────────┬─────────┘               │
                                   │ proxy_pass :4321          │
                                   ▼                           │
                          ┌─────────────────────┐             │
                          │   Node.js (Astro)    │             │
                          │  managed by systemd   │             │
                          │                       │             │
                          │  ┌─────────────────┐  │             │
                          │  │  middleware.ts   │  │             │
                          │  │  (auth gate)     │  │             │
                          │  └─────────────────┘  │             │
                          │  ┌─────────────────┐  │             │
                          │  │  /api/* routes   │──┼─────────────┘
                          │  └────────┬────────┘  │  (kirim file/pesan)
                          └───────────┼────────────┘
                                      │ read/write
                                      ▼
                          ┌─────────────────────┐
                          │  data/<email>.json    │
                          │  (single source of    │
                          │   truth per user)      │
                          └─────────────────────┘
                                      ▲
                                      │ tar + read
                          ┌─────────────────────┐
                          │  crontab (VPS)        │
                          │  scripts/monthly-      │
                          │  backup.sh             │
                          └─────────────────────┘
```

**Prinsip utama:** `data/<email>.json` adalah **single source of truth**. Dashboard, Shortcut, laporan Excel, dan backup semuanya baca/tulis ke file yang sama — tidak ada cache atau salinan data terpisah, sehingga tidak ada masalah sinkronisasi antar fitur.

### Alur Autentikasi

1. User login dengan email (harus ada di `ALLOWED_EMAILS`) + password miliknya sendiri yang dibuat lewat link undangan (`TASKORA_PASSWORD` hanya cadangan untuk email yang belum daftar)
2. Server generate session token (HMAC-signed, custom implementation di `session.ts`, bukan library JWT eksternal), simpan sebagai cookie
3. `middleware.ts` cek cookie ini di setiap request halaman (bukan API) — kalau tidak valid, redirect ke `/login`
4. Endpoint `/api/*` tidak melalui middleware auth ini — masing-masing endpoint punya proteksi sendiri (session untuk dashboard API, token statis terpisah untuk Shortcut API)

**Kenapa 2 sistem auth berbeda (session vs token)?** Dashboard dipakai manusia lewat browser (butuh session yang persist otomatis). Shortcut dipakai lewat automation (tidak bisa "login" dan simpan cookie), jadi butuh token statis yang disimpan sekali di config Shortcut.

### Alur Input Transaksi (2 jalur, 1 tujuan)

**Jalur 1 — Dashboard (browser):**
```
User isi form di /finance
    → POST /api/save (Zustand store, debounced 300ms)
    → Tulis ke data/<email>.json
```

**Jalur 2 — iPhone Shortcut:**
```
Shortcut app → pilih Income/Expense
    → GET /api/shortcut/categories?type=...   (fetch kategori sesuai tipe)
    → GET /api/shortcut/accounts               (fetch daftar akun)
    → POST /api/shortcut/transaction            (kirim categoryName + accountName
                                                  sebagai teks; server resolve jadi
                                                  categoryId/accountId)
    → Tulis ke data/<email>.json
```

Kedua jalur menulis ke file yang sama — tidak ada perbedaan sumber data antara input manual dan Shortcut.

### Alur Laporan Excel Bulanan

```
Trigger: klik "Export Excel" di dashboard  ATAU  cron tanggal 1 jam 08:00
    → GET /api/reports/monthly  atau  POST /api/cron/monthly-report
    → Baca data/<email>.json → filter transaksi bulan tsb
    → Hitung metrics (total income/expense, net, top kategori, dst) di Node
    → Render 3 chart (Pie, Column, Line) → PNG via chartjs-node-canvas
    → Susun workbook (exceljs): Dashboard + Transactions + Categories + Accounts + Summary
    → Manual: browser download file
    → Cron: kirim ke bot Telegram (bot notifikasi user + backup bot)
```

**Kenapa chart berupa gambar PNG, bukan native Excel chart?** Sempat dicoba pakai template `.xlsx` dengan native chart (openpyxl), tapi ternyata `exceljs` **menghapus semua chart** kalau file dibuka-lalu-disimpan ulang. Karena laporan ini sifatnya snapshot/arsip (bukan template yang terus di-edit live), render chart jadi gambar statis adalah solusi yang lebih stabil.

### Alur Backup Bulanan

```
Cron tanggal 1 jam 08:00 → scripts/monthly-backup.sh
    → [1] tar folder data/ → kirim ke Backup Bot Telegram
    → [2] trigger endpoint laporan Excel (lihat alur di atas)

Retensi lokal (VPS): auto-hapus file backup setelah 180 hari
Retensi Telegram: tidak ada (tersimpan permanen di chat, tidak makan storage VPS)
```

### Kenapa JSON file, bukan database?

Aplikasi ini didesain untuk skala kecil (personal/beberapa user), di mana kompleksitas setup database (migration, connection pool, backup strategy terpisah) tidak sepadan dengan manfaatnya.

**Trade-off yang disadari:**
- Simpel untuk deploy & backup (tinggal copy file)
- Tidak ada dependency database eksternal
- Tidak cocok untuk banyak user concurrent menulis ke file yang sama secara bersamaan (potensi race condition — lihat Known Limitations)
- Tidak ada query kompleks (semua filter/agregasi dilakukan di memory Node, bukan di level storage)

---

## Struktur Folder (bagian penting)

```
src/
├── pages/
│   ├── api/
│   │   ├── auth/           # login, logout, status
│   │   ├── shortcut/       # accounts, categories, transaction (untuk iPhone)
│   │   ├── reports/        # generate Excel laporan
│   │   └── cron/           # reminder, monthly-report (dipanggil crontab)
│   ├── login.astro
│   ├── dashboard.astro     # task dashboard
│   └── finance.astro       # finance dashboard
├── components/
│   └── finance/            # FinanceDashboard.tsx, modal tambah transaksi/akun
├── lib/
│   ├── server/              # logic server-only: auth, session, rate limit, excel report, telegram
│   ├── finance/              # default categories, formatting
│   └── taskState.ts          # normalize & migrate struktur data
├── store/
│   └── useAppStore.ts        # Zustand store (client state + sync ke server)
└── middleware.ts              # auth gate untuk halaman HTML

scripts/
└── monthly-backup.sh          # backup data + trigger laporan (dijalankan crontab)

data/                           # JSON per user (git-ignored, JANGAN commit)
```

---

## Environment Variables

Lihat [`.env.example`](./.env.example) untuk daftar lengkap dan penjelasan tiap variable.

---

## Kontribusi / Development

```bash
git clone <repo-url>
cd Taskora
npm install
cp .env.example .env    # isi sesuai kebutuhan
npm run dev
```

Struktur data test bisa dilihat langsung di `data/*.json` setelah login pertama kali (file otomatis dibuat).

---

## Known Limitations

- `TASKORA_PASSWORD` masih berlaku untuk email yang belum daftar, jadi harus panjang, acak, dan rahasia
- Storage JSON file tidak cocok untuk banyak user concurrent (race condition mungkin terjadi kalau 2 request nulis bersamaan ke file yang sama dalam waktu sangat berdekatan)
- Belum ada fitur budget per kategori (laporan Excel karena itu tidak punya sheet Budget)
- Rate limiting bersifat in-memory per-instance — reset kalau service di-restart


## Kredit

Awalnya berdasarkan [almoce/Taskflow](https://github.com/almoce/Taskflow), lalu sebagian besar ditulis ulang.

## Lisensi

[MIT](./LICENSE)
