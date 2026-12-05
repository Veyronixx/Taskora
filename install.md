# Taskflow: Panduan Instalasi Lengkap

Panduan ini membawa kamu dari VPS kosong sampai Taskflow jalan di `https://app.domainmu.com`. Isinya mencakup HTTPS, akun pengguna, notifikasi Telegram/Discord, pengingat otomatis, backup terenkripsi, dan auto-deploy dari GitHub. Ikuti urutannya dari atas. Bagian yang ditandai **opsional** boleh dilewati.

Semua contoh memakai nilai berikut. Ganti dengan milikmu sendiri:

| Placeholder | Arti |
|---|---|
| `app.domainmu.com` | domain atau subdomain aplikasi |
| `website` | user Linux yang menjalankan aplikasi |
| `/var/www/Taskflow` | folder aplikasi di VPS |
| `taskflow` | nama service systemd |

> Nama folder `/var/www/Taskflow` dan service `taskflow` dipakai langsung oleh `update.sh` dan `scripts/monthly-backup.sh`. Kalau kamu memakai nama lain, ubah juga kedua file itu.

---

## Daftar isi

1. [Cara kerja singkat](#1-cara-kerja-singkat)
2. [Kebutuhan](#2-kebutuhan)
3. [Coba di komputer sendiri (lokal)](#3-coba-di-komputer-sendiri-lokal)
4. [Referensi lengkap `.env`](#4-referensi-lengkap-env)
5. [Siapkan VPS](#5-siapkan-vps)
6. [Pasang aplikasi di VPS](#6-pasang-aplikasi-di-vps)
7. [Jalankan sebagai service (systemd)](#7-jalankan-sebagai-service-systemd)
8. [Nginx dan HTTPS](#8-nginx-dan-https)
9. [Membuat akun pengguna (undangan)](#9-membuat-akun-pengguna-undangan)
10. [Notifikasi Telegram dan Discord (opsional)](#10-notifikasi-telegram-dan-discord-opsional)
11. [Cron: pengingat dan laporan bulanan](#11-cron-pengingat-dan-laporan-bulanan)
12. [Backup harian terenkripsi ke Google Drive (opsional)](#12-backup-harian-terenkripsi-ke-google-drive-opsional)
13. [Memulihkan dari backup](#13-memulihkan-dari-backup)
14. [iPhone Shortcut (opsional)](#14-iphone-shortcut-opsional)
15. [Auto-deploy dari GitHub (opsional)](#15-auto-deploy-dari-github-opsional)
16. [Update manual](#16-update-manual)
17. [Troubleshooting](#17-troubleshooting)
18. [Checklist keamanan](#18-checklist-keamanan)

---

## 1. Cara kerja singkat

- **Aplikasi:** Astro 4 (mode server) + React + Tailwind, dijalankan Node.js sebagai satu proses (`node ./dist/server/entry.mjs`).
- **Tanpa database.** Semua data disimpan sebagai file JSON di folder `data/`:
  - `data/<email>.json`: tugas, transaksi, akun keuangan, rencana, dan pengaturan notifikasi milik satu pengguna.
  - `data/_auth/`: hash password, undangan, dan token Shortcut.
- **Penulisan file aman.** Setiap simpan ditulis ke file sementara lalu di-rename (atomik), dan antrean per file mencegah dua penulisan bertabrakan. Antrean ini ada di memori, jadi **jalankan aplikasi sebagai satu proses saja**. Jangan pakai cluster atau PM2 dengan banyak instance.
- **Tugas terjadwal** (pengingat, laporan bulanan) berupa endpoint `/api/cron/*` yang dipanggil `cron` di VPS dengan `CRON_SECRET`.
- **Koneksi keluar** yang dibutuhkan server: `api.telegram.org`, `discord.com` (kalau notifikasi dipakai), dan `api.frankfurter.app` (kurs USD/EUR untuk perkiraan Rupiah tagihan valas).

Karena seluruh data ada di `data/`, backup cukup dengan menyalin folder itu beserta `.env`.

---

## 2. Kebutuhan

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 20 LTS (minimal 18.17) | `node -v` |
| npm | bawaan Node | `npm -v` |
| Git | bebas | `git --version` |

Untuk production:

- VPS Linux. Panduan ini memakai Ubuntu 22.04/24.04 dengan RAM minimal 1 GB. Build Astro butuh memori; di VPS 512 MB tambahkan swap dulu.
- Domain yang DNS-nya bisa kamu atur.
- Akses SSH ke VPS.

---

## 3. Coba di komputer sendiri (lokal)

Langkah ini opsional, tapi berguna untuk mencoba perubahan sebelum dipasang di VPS.

```bash
git clone https://github.com/Veyronixx/Taskora.git
cd Taskora
npm ci
cp .env.example .env
```

Isi `.env` minimal seperti ini (penjelasan tiap variabel ada di [bagian 4](#4-referensi-lengkap-env)):

```env
TASKFLOW_PASSWORD=isi_string_acak_panjang
SESSION_SECRET=isi_string_acak_panjang_lain
ALLOWED_EMAILS=kamu@contoh.com
CRON_SECRET=isi_string_acak_ketiga
PORT=4321
```

Buat string acak dengan perintah ini. Jalankan sekali untuk tiap variabel, jangan pakai nilai yang sama dua kali:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Jalankan:

```bash
npm run dev
```

Buka `http://localhost:4321`. Kamu akan diarahkan ke `/login`. Untuk membuat password, ikuti [bagian 9](#9-membuat-akun-pengguna-undangan) dengan URL `http://localhost:4321`.

Untuk mencoba hasil build production di lokal:

```bash
npm run build
npm start
```

---

## 4. Referensi lengkap `.env`

File `.env` berada di folder utama aplikasi dan **tidak pernah di-commit** (sudah ada di `.gitignore`).

### Wajib

Login hanya aktif kalau **ketiga** variabel pertama terisi. Kalau salah satu kosong, aplikasi terbuka tanpa login dan halaman `/login` membalas error 503.

| Variabel | Fungsi |
|---|---|
| `TASKFLOW_PASSWORD` | Saklar login, sekaligus password cadangan bagi email di `ALLOWED_EMAILS` yang **belum** membuat password lewat undangan. Isi dengan string acak panjang dan jangan dibagikan ke siapa pun. Pengguna normal tidak memakai nilai ini. |
| `SESSION_SECRET` | Kunci untuk menandatangani cookie login. Kalau diganti, semua orang otomatis logout. |
| `ALLOWED_EMAILS` | Daftar email yang boleh punya akun, dipisah koma: `a@contoh.com,b@contoh.com`. |
| `CRON_SECRET` | Kunci untuk memanggil endpoint `/api/cron/*`. Tanpa ini pengingat dan laporan bulanan tidak jalan. |

### Opsional

| Variabel | Fungsi |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Token bot utama untuk pengingat dan notifikasi transaksi ke Telegram pengguna. |
| `BACKUP_BOT_TOKEN`, `BACKUP_CHAT_ID` | Bot kedua yang selalu menerima laporan Excel bulanan dan backup bulanan, apa pun pengaturan pengguna. |
| `TELEGRAM_WEBHOOK_SECRET` | Rahasia webhook supaya pengguna bisa mengambil Chat ID sendiri lewat bot ([10.3](#103-chat-id-swalayan-lewat-webhook)). |
| `PUBLIC_TELEGRAM_BOT_USERNAME` | Username bot tanpa `@`, untuk tombol "Buka bot Telegram" di pengaturan akun. |
| `PORT` | Port aplikasi. Default `4321`. |
| `SHORTCUT_TOKEN`, `SHORTCUT_USER_EMAIL` | Cara lama: satu token Shortcut statis untuk satu email. Hanya untuk kompatibilitas. Instalasi baru tidak perlu mengisinya, karena setiap pengguna sudah mendapat token sendiri ([bagian 14](#14-iphone-shortcut-opsional)). |

> **Setiap kali `.env` diubah, jalankan build ulang lalu restart.** Sebagian nilai ikut tertanam saat build (terutama yang berawalan `PUBLIC_`).
>
> ```bash
> npm run build && sudo systemctl restart taskflow
> ```

---

## 5. Siapkan VPS

Masuk ke VPS sebagai root atau user yang punya `sudo`.

### 5.1 Paket dasar

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git nginx certbot python3-certbot-nginx
node -v   # harus v20.x
```

### 5.2 User khusus aplikasi

Jangan jalankan aplikasi sebagai root.

```bash
sudo adduser website
```

### 5.3 Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

Port 4321 sengaja **tidak** dibuka. Aplikasi hanya diakses lewat Nginx.

### 5.4 Swap (kalau RAM ≤ 1 GB)

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## 6. Pasang aplikasi di VPS

### 6.1 Clone

```bash
sudo mkdir -p /var/www && sudo chown website:website /var/www
sudo -iu website
cd /var/www
git clone git@github.com:Veyronixx/Taskora.git
cd Taskora
```

Kalau repo privat, VPS butuh **deploy key** supaya bisa `git clone`/`git pull`:

```bash
ssh-keygen -t ed25519 -C "taskflow-vps" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

Salin hasil `cat` ke GitHub: repo → **Settings → Deploy keys → Add deploy key**. Biarkan "Allow write access" tidak dicentang. Setelah itu ulangi `git clone`.

> `update.sh` mengecek bahwa remote `origin` persis `git@github.com:Veyronixx/Taskora.git`. Kalau kamu memakai fork, ganti `EXPECTED_REPO` di `update.sh`.

### 6.2 Install dan build

```bash
npm ci
npm run build
```

`npm ci` memasang versi persis dari `package-lock.json`. Paket `canvas` (dipakai untuk grafik di laporan Excel) biasanya sudah membawa binary siap pakai. Kalau install-nya gagal dengan error kompilasi, pasang dependensi berikut lalu ulangi `npm ci`:

```bash
sudo apt install -y build-essential libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev
```

### 6.3 Buat `.env`

```bash
cp .env.example .env
nano .env
```

Isi sesuai [bagian 4](#4-referensi-lengkap-env). **Buat nilai rahasia baru khusus production**, jangan memakai ulang nilai dari lokal. Lalu build ulang supaya nilainya terbaca:

```bash
npm run build
```

### 6.4 Kunci izin file

```bash
mkdir -p data/_auth
chmod 600 .env
chmod 700 data data/_auth
```

---

## 7. Jalankan sebagai service (systemd)

Dengan systemd, aplikasi otomatis jalan lagi setelah crash atau reboot.

```bash
sudo nano /etc/systemd/system/taskflow.service
```

```ini
[Unit]
Description=Taskflow
After=network.target

[Service]
Type=simple
User=website
WorkingDirectory=/var/www/Taskflow
EnvironmentFile=/var/www/Taskflow/.env
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
ExecStart=/usr/bin/node ./dist/server/entry.mjs
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

`WorkingDirectory` penting: aplikasi mencari folder `data/` relatif terhadap folder ini.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now taskflow
sudo systemctl status taskflow
curl -I http://127.0.0.1:4321/login   # harus HTTP/1.1 200
```

Log langsung:

```bash
journalctl -u taskflow -f
```

---

## 8. Nginx dan HTTPS

### 8.1 DNS

Di panel domain, buat record:

```
Type:  A
Name:  app
Value: <IP VPS>
```

Tunggu sampai `ping app.domainmu.com` membalas dengan IP VPS.

### 8.2 Konfigurasi Nginx

```bash
sudo nano /etc/nginx/sites-available/taskflow
```

```nginx
server {
    listen 80;
    server_name app.domainmu.com;

    client_max_body_size 5m;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

`X-Forwarded-For` dan `X-Forwarded-Proto` wajib ada. Header pertama dipakai pembatas percobaan login per IP, yang kedua menentukan apakah cookie login diberi flag `Secure`.

```bash
sudo ln -s /etc/nginx/sites-available/taskflow /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### 8.3 HTTPS gratis

```bash
sudo certbot --nginx -d app.domainmu.com
sudo certbot renew --dry-run
```

Certbot menambahkan konfigurasi HTTPS dan redirect dari HTTP. Sertifikat diperpanjang otomatis.

Buka `https://app.domainmu.com`. Kamu akan diarahkan ke halaman login. Akun belum ada, jadi lanjut ke bagian berikutnya.

---

## 9. Membuat akun pengguna (undangan)

Taskflow tidak punya pendaftaran publik. Pengelola (kamu, lewat SSH) mengundang tiap orang, lalu mereka membuat password sendiri.

### 9.1 Tambahkan email ke daftar izin

```bash
cd /var/www/Taskflow
nano .env          # tambahkan email ke ALLOWED_EMAILS
npm run build && sudo systemctl restart taskflow
```

### 9.2 Buat link undangan

```bash
node scripts/generate-invite.mjs orang@contoh.com https://app.domainmu.com
```

Hasilnya berupa link sekali pakai yang berlaku 24 jam:

```
https://app.domainmu.com/register?email=orang%40contoh.com&token=a1b2c3...
```

Kirim link lewat jalur pribadi (Telegram, WhatsApp). Siapa pun yang memegang link itu bisa mengklaim akunnya.

### 9.3 Saat link dibuka

Di halaman `/register`, pengguna mengisi password minimal 10 karakter. Server lalu:

1. memeriksa token undangan (email cocok, belum kedaluwarsa, belum dipakai);
2. menyimpan password sebagai hash scrypt dengan salt acak di `data/_auth/`;
3. membuat token iPhone Shortcut pribadi dan menampilkannya **sekali** di layar.

Setelah itu pengguna login di `/login`.

### 9.4 Lupa password

Belum ada fitur reset mandiri. Hapus entri email tersebut dari `data/_auth/credentials.json` (backup file itu dulu), lalu buat undangan baru seperti di 9.2.

> Selama email ada di `ALLOWED_EMAILS` tapi belum punya password, email itu bisa login memakai `TASKFLOW_PASSWORD`. Itu sebabnya nilai tersebut harus acak dan rahasia.

---

## 10. Notifikasi Telegram dan Discord (opsional)

Setiap pengguna menyalakan notifikasinya sendiri di **Akun → Pengaturan**. Server hanya perlu bot Telegram. Discord tidak butuh pengaturan apa pun di server.

### 10.1 Buat bot Telegram

1. Buka **@BotFather** di Telegram, kirim `/newbot`, lalu ikuti langkahnya.
2. Salin token ke `.env` sebagai `TELEGRAM_BOT_TOKEN`.
3. Catat username bot (berakhiran `bot`) untuk `PUBLIC_TELEGRAM_BOT_USERNAME`.
4. Opsional: buat bot kedua untuk arsip, lalu isi `BACKUP_BOT_TOKEN`.

Build ulang dan restart setelah mengubah `.env`.

### 10.2 Ambil Chat ID secara manual

Cara ini dipakai untuk `BACKUP_CHAT_ID`, atau Chat ID-mu sendiri sebelum webhook dipasang.

1. Buka chat dengan bot, tekan **Start**, kirim pesan apa saja.
2. Buka di browser: `https://api.telegram.org/bot<TOKEN>/getUpdates`.
3. Cari `"chat":{"id":123456789`. Angka itu Chat ID-nya.

### 10.3 Chat ID swalayan lewat webhook

Dengan webhook, pengguna cukup menekan **Start** di bot dan bot langsung membalas Chat ID mereka.

Isi `.env`:

```env
TELEGRAM_WEBHOOK_SECRET=<string acak>
PUBLIC_TELEGRAM_BOT_USERNAME=nama_bot_tanpa_at
```

Build ulang, restart, lalu daftarkan webhook sekali:

```bash
cd /var/www/Taskflow
TOKEN=$(grep '^TELEGRAM_BOT_TOKEN=' .env | cut -d= -f2-)
SECRET=$(grep '^TELEGRAM_WEBHOOK_SECRET=' .env | cut -d= -f2-)
curl -X POST "https://api.telegram.org/bot$TOKEN/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"https://app.domainmu.com/api/telegram/webhook\",\"secret_token\":\"$SECRET\"}"
curl "https://api.telegram.org/bot$TOKEN/getWebhookInfo"
```

Balasan harus `"ok":true`, dan `getWebhookInfo` harus menampilkan URL-mu tanpa `last_error_message`.

> Setelah webhook terpasang, `getUpdates` (10.2) tidak berfungsi lagi untuk bot itu. Untuk kembali: `curl "https://api.telegram.org/bot$TOKEN/deleteWebhook"`.

### 10.4 Discord

Setiap pengguna membuat webhook di server Discord-nya sendiri (**Server Settings → Integrations → Webhooks → New Webhook → Copy Webhook URL**), lalu menempelkan URL itu di **Akun → Pengaturan → Discord**.

### 10.5 Notifikasi yang dikirim

| Kejadian | Telegram | Discord |
|---|---|---|
| Transaksi baru (dari web atau Shortcut) | ✓ | ✓ |
| Tagihan ditandai lunas | ✓ | ✓ |
| Pengingat tugas, tenggat, dan tagihan jatuh tempo | ✓ (lewat cron) | ✓ (lewat cron) |
| Laporan Excel bulanan | ✓ (lewat cron) | – |

---

## 11. Cron: pengingat dan laporan bulanan

Semua endpoint cron menerima `POST` dengan header `Authorization: Bearer <CRON_SECRET>`.

| Endpoint | Fungsi | Jadwal yang disarankan |
|---|---|---|
| `/api/cron/daily-reminders` | ringkasan harian sesuai jam yang diatur pengguna | tiap 5 menit |
| `/api/cron/due-reminders` | tugas mendekati tenggat dan tagihan jatuh tempo besok | tiap 5 menit |
| `/api/cron/custom-task-reminders` | pengingat jam khusus per tugas | tiap 5 menit |
| `/api/cron/monthly-report` | laporan Excel bulan lalu untuk tiap pengguna | tanggal 1, sekali |

Setiap endpoint mencatat apa yang sudah dikirim, jadi pemanggilan tiap 5 menit tidak menghasilkan pesan ganda.

### 11.1 Pengingat

```bash
sudo -u website crontab -e
```

```cron
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer ISI_CRON_SECRET" https://app.domainmu.com/api/cron/daily-reminders >/dev/null 2>&1
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer ISI_CRON_SECRET" https://app.domainmu.com/api/cron/due-reminders >/dev/null 2>&1
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer ISI_CRON_SECRET" https://app.domainmu.com/api/cron/custom-task-reminders >/dev/null 2>&1
```

### 11.2 Backup bulanan dan laporan Excel

`scripts/monthly-backup.sh` mengerjakan dua hal:

1. membuat arsip `data/` ke `/var/backups/taskflow/` (disimpan 180 hari) dan mengirimnya ke bot backup;
2. memanggil `/api/cron/monthly-report`.

Script memanggil `http://127.0.0.1:4321`. Kalau port atau host-nya berbeda, set `APP_URL` di `.env`. Lalu:

```bash
sudo mkdir -p /var/backups/taskflow && sudo chown website:website /var/backups/taskflow
chmod +x /var/www/Taskflow/scripts/monthly-backup.sh
/var/www/Taskflow/scripts/monthly-backup.sh      # tes sekali
sudo touch /var/log/taskflow-monthly-backup.log && sudo chown website:website /var/log/taskflow-monthly-backup.log
```

Tambahkan ke crontab user `website`:

```cron
0 0 1 * * /var/www/Taskflow/scripts/monthly-backup.sh >> /var/log/taskflow-monthly-backup.log 2>&1
```

> Script ini sudah memanggil `monthly-report`. **Jangan** tambahkan baris `curl .../monthly-report` terpisah, karena laporan akan terkirim dua kali.

Selain laporan otomatis ini, pengguna bisa mengunduh laporan Excel kapan saja dari halaman **Laporan**.

---

## 12. Backup harian terenkripsi ke Google Drive (opsional)

Backup bulanan saja bisa kehilangan data sampai sebulan. Bagian ini menambahkan backup harian yang dienkripsi dengan [age](https://github.com/FiloSottile/age) lalu diunggah ke Google Drive dengan [rclone](https://rclone.org), dikelompokkan per folder bulan (`2026-12/`, `2027-01/`, …).

Enkripsinya memakai pasangan kunci. VPS hanya memegang **kunci publik**, sehingga orang yang membobol VPS atau akun Drive tetap tidak bisa membuka backup tanpa kunci privat yang kamu simpan di tempat lain.

### 12.1 Buat kunci age (di komputermu sendiri, bukan di VPS)

```bash
age-keygen -o taskflow-backup.key
```

Simpan isi `taskflow-backup.key` di password manager. **Kalau kunci ini hilang, semua backup tidak bisa dibuka.** Catat baris `# public key: age1...` untuk langkah berikutnya.

### 12.2 Pasang age dan rclone di VPS

```bash
sudo apt install -y age
curl https://rclone.org/install.sh | sudo bash
```

### 12.3 Hubungkan rclone ke Google Drive

VPS tidak punya browser, jadi otorisasinya dilakukan dari komputermu.

1. Di VPS, sebagai user `website`, jalankan `rclone config`:
   - `n` (new remote), nama: `gdrive`, storage: `drive`;
   - `client_id` dan `client_secret`: kosongkan;
   - scope: pilih **`drive.file`** (rclone hanya bisa melihat file yang ia buat sendiri);
   - `service_account_file`: kosong, advanced config: `n`;
   - **"Use web browser to automatically authenticate?" → `n`**.
2. rclone menampilkan perintah `rclone authorize "drive" "..."`. Jalankan perintah itu di **komputermu** (pasang rclone dulu kalau belum ada), login Google di browser, lalu salin token yang muncul kembali ke VPS.
3. "Configure this as a Shared Drive?" → `n`. Simpan dengan `y`, keluar dengan `q`.
4. Tes: `rclone lsd gdrive:`

> Tanpa `client_id` sendiri, rclone memakai kuota bersama dan kadang terkena `RATE_LIMIT_EXCEEDED`. Itu hanya membuat proses lebih lambat karena rclone mencoba ulang sendiri; backup tetap masuk.

### 12.4 Script backup harian

```bash
sudo nano /usr/local/bin/taskflow-daily-backup.sh
```

```bash
#!/bin/bash
# Taskflow: backup harian data + .env, dienkripsi age, diunggah ke Google Drive per folder bulan.
set -uo pipefail

APP_DIR="/var/www/Taskflow"
TMP_DIR="$(mktemp -d)"
STAMP="$(date +%Y-%m-%d_%H%M)"
MONTH="$(date +%Y-%m)"
AGE_RECIPIENT="age1...ganti_dengan_kunci_publikmu"
RCLONE_CONF="/home/website/.config/rclone/rclone.conf"
REMOTE="gdrive:Taskflow-Backup/$MONTH"

trap 'rm -rf "$TMP_DIR"' EXIT

ARCHIVE="$TMP_DIR/taskflow-$STAMP.tar.gz"
crontab -l > "$TMP_DIR/crontab.txt" 2>/dev/null || echo "# crontab kosong" > "$TMP_DIR/crontab.txt"
tar -czf "$ARCHIVE" -C "$APP_DIR" data .env -C "$TMP_DIR" crontab.txt

age -r "$AGE_RECIPIENT" -o "$ARCHIVE.age" "$ARCHIVE"

if rclone --config "$RCLONE_CONF" copy "$ARCHIVE.age" "$REMOTE" --retries 5 --low-level-retries 10; then
  echo "[taskflow-daily-backup] $STAMP OK -> $REMOTE"
else
  echo "[taskflow-daily-backup] $STAMP GAGAL upload ke Drive"
  exit 1
fi
```

Arsipnya berisi `data/`, `.env`, dan `crontab.txt`, yaitu semua yang dibutuhkan untuk memasang ulang di server baru ([bagian 13](#13-memulihkan-dari-backup)).

```bash
sudo chmod 755 /usr/local/bin/taskflow-daily-backup.sh
sudo -u website /usr/local/bin/taskflow-daily-backup.sh   # tes
rclone lsf gdrive:Taskflow-Backup/ -R                     # cek hasilnya
```

Jadwalkan setiap hari jam 01:00 di crontab user `website` (user yang memiliki konfigurasi rclone):

```cron
0 1 * * * /usr/local/bin/taskflow-daily-backup.sh >> /var/log/taskflow-daily-backup.log 2>&1
```

Buat file log-nya dulu: `sudo touch /var/log/taskflow-daily-backup.log && sudo chown website:website /var/log/taskflow-daily-backup.log`.

Opsional: kirim juga file `.age` ke webhook Discord atau bot Telegram sebagai salinan kedua. Batas ukuran file webhook Discord sekitar 10 MB.

---

## 13. Memulihkan dari backup

Lakukan latihan pemulihan sekali setelah backup pertama jadi, supaya kamu yakin backup-nya bisa dibuka.

### 13.1 Sumber backup

Backup bisa diambil dari mana saja di bawah ini. Langkah pemulihannya sama untuk semua sumber.

| Sumber | Dikirim oleh | Bentuk file | Isi | Terenkripsi |
|---|---|---|---|---|
| Google Drive `Taskflow-Backup/YYYY-MM/` | backup harian ([bagian 12](#12-backup-harian-terenkripsi-ke-google-drive-opsional)) | `taskflow-<tanggal>.tar.gz.age` | `data/`, `.env`, `crontab.txt` | ya (age) |
| Discord (channel backup) | backup harian, kalau kamu menambahkan kiriman ke webhook | `.tar.gz` atau `.tar.gz.age` | sama dengan isi yang di-`tar` script-mu | tergantung script |
| Telegram (bot backup) | `monthly-backup.sh`, tiap tanggal 1 | `data-YYYY-MM-DD.tar.gz` | `data/` saja | tidak |
| VPS `/var/backups/taskflow/` | `monthly-backup.sh` | `data-YYYY-MM-DD.tar.gz` | `data/` saja | tidak |

Pilih file **terbaru** yang tersedia. Backup harian (Drive/Discord) kehilangan paling banyak satu hari data, sedangkan backup bulanan (Telegram) bisa sampai sebulan.

Folder `data/` sudah memuat semuanya: data tiap pengguna, password (hash), dan token Shortcut. Setelah dipulihkan, semua orang bisa login dengan password lama dan Shortcut di iPhone tetap jalan tanpa diubah.

### 13.2 Unduh file backup

**Dari Google Drive.** Unduh lewat web Drive, atau dengan rclone:

```bash
rclone lsf gdrive:Taskflow-Backup/ -R                                   # cari file terbaru
rclone copy gdrive:Taskflow-Backup/2026-12/taskflow-2026-12-02_0100.tar.gz.age .
```

**Dari Discord.** Buka channel backup, klik lampiran `.tar.gz` (atau `.tar.gz.age`) pada pesan terbaru, lalu tekan ikon unduh. Di HP: tekan lama lampiran, pilih **Save/Download**. Lampiran Discord bisa kedaluwarsa kalau link-nya disalin ke luar, jadi unduh langsung dari aplikasinya.

**Dari Telegram.** Buka chat bot backup, cari dokumen `data-YYYY-MM-DD.tar.gz` dengan caption "Data backup - …", lalu tekan **⋯ → Save as…** (desktop) atau **⋮ → Save to Downloads** (HP). Laporan Excel di chat yang sama bukan backup data; abaikan saja.

**Dari VPS.** File bulanan ada di `/var/backups/taskflow/`:

```bash
ls -lt /var/backups/taskflow/ | head
```

### 13.3 Buka dan periksa arsip

Lakukan di komputermu kalau file-nya terenkripsi (`.age`), karena kunci privat age tidak pernah disimpan di VPS. File `.tar.gz` biasa boleh dibuka di mana saja.

1. **Dekripsi** (hanya untuk file berakhiran `.age`):

   ```bash
   age -d -i taskflow-backup.key -o restore.tar.gz taskflow-2026-12-02_0100.tar.gz.age
   ```

   File `.tar.gz` dari Telegram atau Discord tanpa `.age` tidak perlu langkah ini. Ganti namanya jadi `restore.tar.gz` supaya perintah berikutnya cocok.

2. **Cek isinya sebelum dipakai.** Isi arsip bisa berbeda tergantung script yang membuatnya:

   ```bash
   tar -tzf restore.tar.gz | head -30
   ```

   Yang dicari: folder `data/` yang berisi `_auth/` dan file `*_at_*.json` (satu per pengguna). Kalau path-nya panjang (misalnya `var/www/Taskflow/data/...`), tidak apa-apa; langkah berikut tetap bisa menemukannya.

3. **Ekstrak ke folder sementara** dan cari lokasi `data/` serta `.env`:

   ```bash
   mkdir -p ~/restore && tar -xzf restore.tar.gz -C ~/restore
   RESTORE_DATA=$(dirname "$(find ~/restore -type d -name _auth | head -1)")
   RESTORE_ENV=$(find ~/restore -maxdepth 6 -name .env | head -1)
   echo "data: $RESTORE_DATA"; echo ".env: ${RESTORE_ENV:-tidak ada di arsip ini}"
   ls -la "$RESTORE_DATA" "$RESTORE_DATA/_auth"
   ```

   Pastikan `credentials.json` ada di `_auth/` dan file JSON pengguna ukurannya wajar (tidak 0 byte). Kalau `RESTORE_DATA` kosong, arsip ini tidak berisi data Taskflow; coba file lain.

Kalau langkah 3 dijalankan di komputermu, kirim arsipnya ke VPS lalu ulangi langkah 3 di sana:

```bash
scp restore.tar.gz website@IP_VPS:~/
```

### 13.4 Pulihkan di server yang sama

Masih memakai `RESTORE_DATA` dari 13.3:

```bash
sudo systemctl stop taskflow
cd /var/www/Taskflow
mv data data.lama-$(date +%s)         # simpan data sekarang, jangan langsung dihapus
cp -a "$RESTORE_DATA" /var/www/Taskflow/data
sudo chown -R website:website data && chmod 700 data data/_auth
sudo systemctl start taskflow
```

Login dan periksa datanya. Kalau sudah benar, `data.lama-*` dan `~/restore` boleh dihapus.

> **Memulihkan satu pengguna saja.** Kalau hanya data satu orang yang rusak, salin file miliknya saja, misalnya `cp "$RESTORE_DATA/nama_at_contoh_dot_com.json" /var/www/Taskflow/data/`, setelah service dihentikan. Data pengguna lain tidak ikut mundur.

### 13.5 Pindah ke server baru dengan data lama

Urutannya: pasang aplikasi seperti biasa, tapi **pakai `.env` dan `data/` dari backup**, bukan yang baru.

1. **Siapkan server baru** sesuai [bagian 5](#5-siapkan-vps) dan [6.1–6.2](#61-clone) (user, Node, clone, `npm ci`). Lewati 6.3: jangan membuat `.env` baru.
2. **Ambil dan buka backup** dari Drive, Discord, atau Telegram sesuai [13.2](#132-unduh-file-backup) dan [13.3](#133-buka-dan-periksa-arsip). Langkah 3 di 13.3 dijalankan di server baru, sebagai user `website`.

3. **Pasang `data/`, `.env`, dan crontab dari arsip:**

   ```bash
   cd /var/www/Taskflow
   rm -rf data && cp -a "$RESTORE_DATA" data          # data/ hasil clone hanya berisi contoh
   [ -n "$RESTORE_ENV" ] && cp "$RESTORE_ENV" .env
   find ~/restore -name crontab.txt -exec cp {} ~/crontab.txt \;   # hanya ada di backup harian
   chmod 600 .env && chmod 700 data data/_auth
   ```

   Kalau arsipmu tidak berisi `.env` (backup bulanan dari Telegram atau VPS), buat `.env` baru sesuai [bagian 4](#4-referensi-lengkap-env). Akun dan data tetap utuh. Bedanya, semua orang harus login ulang karena `SESSION_SECRET` baru, dan cron perlu `CRON_SECRET` baru. Pastikan `ALLOWED_EMAILS` berisi email yang sama seperti dulu; kalau tidak, pengguna lama tidak bisa login walaupun datanya ada.

4. **Sesuaikan `.env` bila domain berubah.** `.env` sendiri tidak berisi domain, tapi URL juga tertulis di tempat lain:
   - `APP_URL` di `.env`, kalau diisi;
   - URL di setiap baris crontab;
   - webhook Telegram (daftarkan ulang, [10.3](#103-chat-id-swalayan-lewat-webhook));
   - URL di Shortcut iPhone tiap pengguna.

5. **Build dan nyalakan:**

   ```bash
   npm run build
   ```

   Lanjutkan [bagian 7](#7-jalankan-sebagai-service-systemd) (systemd) dan [bagian 8](#8-nginx-dan-https) (Nginx + HTTPS).

6. **Pasang lagi crontab.** Lihat isi lama dengan `cat ~/crontab.txt`, ganti domain kalau berubah, lalu masukkan lewat `crontab -e`. Atau pasang langsung dengan `crontab ~/crontab.txt` kalau tidak ada yang berubah.

7. **Pasang lagi yang tidak ikut di backup:**
   - script `/usr/local/bin/taskflow-daily-backup.sh` dan konfigurasi rclone ([bagian 12](#12-backup-harian-terenkripsi-ke-google-drive-opsional));
   - aturan sudoers, deploy key, dan secret `VPS_HOST`/`VPS_KNOWN_HOSTS` di GitHub kalau memakai auto-deploy ([bagian 15](#15-auto-deploy-dari-github-opsional)).

8. **Pindahkan DNS** ke IP baru. Jalankan `certbot` setelah DNS mengarah ke server baru.

9. **Cek:** login dengan akun lama, coba satu transaksi dari Shortcut, lalu jalankan satu perintah cron secara manual.

10. **Matikan server lama** (`sudo systemctl disable --now taskflow`) supaya pengingat tidak terkirim dua kali dan tidak ada yang menulis ke data lama. Simpan servernya beberapa hari sebelum dihapus.

---

## 14. iPhone Shortcut (opsional)

Shortcut memungkinkan transaksi dicatat dari iPhone tanpa membuka browser. Setiap pengguna punya token sendiri.

### 14.1 Mendapatkan token

- Ditampilkan sekali setelah mendaftar lewat undangan.
- Kalau hilang: **Akun → Pengaturan → token iPhone Shortcut → Buat ulang**. Token lama langsung tidak berlaku.
- Lewat SSH, untuk darurat: `node scripts/generate-shortcut-token.mjs orang@contoh.com`

### 14.2 Endpoint

Semua permintaan memakai header `x-shortcut-token: <token>`. Server menentukan pemilik data dari token saja.

| Endpoint | Fungsi |
|---|---|
| `GET /api/shortcut/accounts` | daftar nama akun keuangan |
| `GET /api/shortcut/categories?type=expense` (atau `income`) | daftar kategori sesuai jenis |
| `POST /api/shortcut/transaction` | simpan transaksi baru |

Contoh body `POST`:

```json
{
  "type": "expense",
  "amount": 25000,
  "title": "Makan siang",
  "accountName": "Cash",
  "categoryName": "Makan",
  "note": "opsional"
}
```

`accountName` dan `categoryName` harus sama dengan nama di dashboard (huruf besar/kecil diabaikan). Kalau tidak cocok, balasan error menyertakan daftar nama yang valid.

### 14.3 Menyusun Shortcut

1. **Choose from Menu**: Pengeluaran/Pemasukan, simpan sebagai variabel bernilai `expense`/`income`.
2. **Get Contents of URL** (GET) ke `/api/shortcut/categories?type=<variabel>` dengan header token.
3. **Choose from List** untuk memilih kategori.
4. Ulangi pola yang sama untuk `/api/shortcut/accounts`.
5. **Ask for Input** untuk nominal, judul, dan catatan.
6. **Get Contents of URL** (POST, Request Body: JSON) ke `/api/shortcut/transaction`.

Masukkan semua nilai dinamis lewat pemilih **variabel**, jangan diketik sebagai teks biasa. Ini penyebab error yang paling sering.

---

## 15. Auto-deploy dari GitHub (opsional)

Dengan `.github/workflows/deploy.yml`, setiap push ke `main` membuat GitHub Actions masuk ke VPS lewat SSH dan menjalankan `/var/www/Taskflow/update.sh`. Script itu menjalankan `git pull --ff-only`, `npm ci`, `npm run build`, lalu me-restart service dan mengecek service-nya hidup.

> Artinya **setiap push ke `main` langsung masuk production**. Coba perubahan di lokal dulu.

### 15.1 Kunci SSH untuk GitHub Actions

Di komputermu:

```bash
ssh-keygen -t ed25519 -C "github-actions-taskflow" -f taskflow_deploy -N ""
```

Di VPS, tambahkan isi `taskflow_deploy.pub` ke `/home/website/.ssh/authorized_keys`:

```bash
sudo -iu website
mkdir -p ~/.ssh && chmod 700 ~/.ssh
nano ~/.ssh/authorized_keys     # tempel satu baris kunci publik
chmod 600 ~/.ssh/authorized_keys
```

### 15.2 Izinkan restart tanpa password

`update.sh` memanggil `sudo -n /usr/bin/systemctl restart taskflow`. Beri izin hanya untuk perintah itu:

```bash
sudo visudo -f /etc/sudoers.d/taskflow-deploy
```

```
website ALL=(root) NOPASSWD: /usr/bin/systemctl restart taskflow
```

### 15.3 Secrets di GitHub

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Isi |
|---|---|
| `VPS_HOST` | IP atau hostname VPS |
| `VPS_PORT` | port SSH, biasanya `22` |
| `VPS_USER` | `website` |
| `VPS_SSH_KEY` | seluruh isi file `taskflow_deploy` (kunci privat) |
| `VPS_KNOWN_HOSTS` | hasil `ssh-keyscan -p 22 <IP VPS>` |

Setelah itu hapus `taskflow_deploy` dari komputermu, atau simpan di password manager.

### 15.4 Pastikan `update.sh` bisa dijalankan

```bash
cd /var/www/Taskflow
chmod +x update.sh
./update.sh        # tes manual sekali
```

Tes deploy dari GitHub: tab **Actions → Taskflow Auto Deploy → Run workflow**. Kalau hijau, auto-deploy siap.

---

## 16. Update manual

Kalau tidak memakai auto-deploy:

```bash
sudo -iu website
cd /var/www/Taskflow
./update.sh
```

Atau langkah demi langkah:

```bash
git pull --ff-only origin main
npm ci
npm run build
sudo systemctl restart taskflow
```

Folder `data/` dan file `.env` tidak tersentuh oleh update karena keduanya tidak dilacak Git.

---

## 17. Troubleshooting

Selalu lihat log dulu:

```bash
journalctl -u taskflow -n 100 --no-pager
```

| Gejala | Kemungkinan penyebab | Solusi |
|---|---|---|
| `502 Bad Gateway` | Service mati | `sudo systemctl status taskflow`, lalu baca log |
| Login membalas "Authentication is not configured" (503) | `TASKFLOW_PASSWORD`, `SESSION_SECRET`, atau `ALLOWED_EMAILS` kosong | Lengkapi `.env`, build ulang, restart |
| Aplikasi terbuka tanpa diminta login | Sama seperti di atas: login nonaktif | Sama seperti di atas |
| Semua orang tiba-tiba logout | `SESSION_SECRET` berubah | Normal; login ulang |
| Satu orang tidak bisa login | Email tidak ada di `ALLOWED_EMAILS`, password salah, atau belum mendaftar | Cek `.env` dan `data/_auth/credentials.json` |
| "Terlalu banyak percobaan" | 5 kali login gagal dalam 15 menit dari IP yang sama | Tunggu 15 menit, atau restart service |
| Link undangan "invalid, expired, or already used" | Lewat 24 jam, sudah dipakai, atau email sudah punya password | Buat undangan baru ([9.2](#92-buat-link-undangan)) |
| Perubahan `.env` tidak terbaca | Belum build ulang | `npm run build && sudo systemctl restart taskflow` |
| `npm ci` gagal di paket `canvas` | Dependensi sistem kurang | Pasang paket di [6.2](#62-install-dan-build) |
| Build berhenti dengan "Killed" | RAM habis | Tambahkan swap ([5.4](#54-swap-kalau-ram--1-gb)) |
| Pengingat tidak pernah datang | Cron belum dipasang atau `CRON_SECRET` salah | Jalankan baris `curl` cron secara manual tanpa `>/dev/null`, lihat balasannya |
| Bot Telegram tidak membalas `/start` | Webhook belum terdaftar | `getWebhookInfo` ([10.3](#103-chat-id-swalayan-lewat-webhook)) |
| Laporan bulanan terkirim dua kali | Ada baris `curl monthly-report` selain `monthly-backup.sh` | Hapus salah satunya dari crontab |
| Shortcut `Unauthorized` | Token salah atau sudah dibuat ulang | Buat token baru ([14.1](#141-mendapatkan-token)) |
| Shortcut "not found" | Nama akun/kategori tidak sama | Lihat daftar nama di balasan error |
| Data tidak tersimpan | Izin folder `data/` | `ls -la data/`; pemiliknya harus `website` |
| rclone "permission denied" pada `rclone.conf` | Script dijalankan oleh user lain | Jalankan dari crontab user `website` |
| Deploy GitHub gagal di `sudo` | Aturan sudoers belum ada | [15.2](#152-izinkan-restart-tanpa-password) |
| Deploy gagal "Incorrect Git repository" | Remote `origin` berbeda dari `EXPECTED_REPO` | `git remote set-url origin git@github.com:...` |

---

## 18. Checklist keamanan

- [ ] `.env` tidak pernah di-commit. Cek riwayatnya dengan `git log --all --full-history -- .env`. Kalau ada hasilnya, ganti **semua** rahasia di dalamnya.
- [ ] Semua rahasia production berbeda dari lokal, dan tidak ada yang dipakai dua kali.
- [ ] `TASKFLOW_PASSWORD` berupa string acak panjang yang tidak diketahui pengguna.
- [ ] `chmod 600 .env` dan `chmod 700 data data/_auth`.
- [ ] Port 4321 tertutup dari luar; hanya 22, 80, dan 443 yang terbuka.
- [ ] Aplikasi berjalan sebagai user `website`, bukan root.
- [ ] Kunci privat backup (age) disimpan di luar VPS, dan pemulihan sudah pernah dicoba.
- [ ] Link undangan dan token Shortcut hanya dikirim lewat jalur pribadi.
- [ ] URL webhook Discord diperlakukan seperti password. Siapa pun yang memegangnya bisa mengirim pesan ke channel-mu. Kalau pernah bocor, hapus lalu buat ulang di Discord.
- [ ] `npm audit` dijalankan sesekali.
