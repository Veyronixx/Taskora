#!/bin/bash
# TaskFlow — Backup data + trigger laporan Excel bulanan, keduanya dikirim ke Backup Bot Telegram
set -uo pipefail

APP_DIR="/var/www/Taskflow"
DATA_DIR="$APP_DIR/data"
BACKUP_DIR="/var/backups/taskflow"
ENV_FILE="$APP_DIR/.env"
DATE=$(date +%Y-%m-%d)
RETENTION_DAYS=180
LOG_PREFIX="[taskflow-monthly-backup]"

echo "$LOG_PREFIX Mulai: $DATE"

# ── Validasi awal ─────────────────────────────────────────────
if [ ! -f "$ENV_FILE" ]; then
  echo "$LOG_PREFIX ERROR: $ENV_FILE tidak ditemukan, berhenti"
  exit 1
fi

BACKUP_BOT_TOKEN=$(grep -E '^BACKUP_BOT_TOKEN=' "$ENV_FILE" | cut -d '=' -f2-)
BACKUP_CHAT_ID=$(grep -E '^BACKUP_CHAT_ID=' "$ENV_FILE" | cut -d '=' -f2-)
CRON_SECRET=$(grep -E '^CRON_SECRET=' "$ENV_FILE" | cut -d '=' -f2-)
APP_URL=$(grep -E '^APP_URL=' "$ENV_FILE" | cut -d '=' -f2-)
APP_URL="${APP_URL:-http://127.0.0.1:4321}"

STEP1_OK=0
STEP2_OK=0

# ── Step 1: Backup data mentah (.tar.gz) → Telegram ───────────
echo "$LOG_PREFIX [1/2] Backup data..."

mkdir -p "$BACKUP_DIR"

if [ ! -d "$DATA_DIR" ] || [ -z "$(ls -A "$DATA_DIR" 2>/dev/null)" ]; then
  echo "$LOG_PREFIX WARNING: $DATA_DIR kosong/tidak ada, skip backup data"
else
  FILENAME="data-$DATE.tar.gz"
  tar -czf "$BACKUP_DIR/$FILENAME" -C "$APP_DIR" data
  SIZE=$(du -h "$BACKUP_DIR/$FILENAME" | cut -f1)
  echo "$LOG_PREFIX Backup lokal dibuat: $BACKUP_DIR/$FILENAME ($SIZE)"

  if [ -z "$BACKUP_BOT_TOKEN" ] || [ -z "$BACKUP_CHAT_ID" ]; then
    echo "$LOG_PREFIX WARNING: BACKUP_BOT_TOKEN/BACKUP_CHAT_ID kosong di .env, skip upload (backup lokal tetap aman)"
  else
    HTTP_CODE=$(curl -s -o /tmp/tg-backup-response.json -w "%{http_code}" \
      -X POST "https://api.telegram.org/bot${BACKUP_BOT_TOKEN}/sendDocument" \
      -F "chat_id=${BACKUP_CHAT_ID}" \
      -F "caption=Data backup - ${DATE}" \
      -F "document=@${BACKUP_DIR}/${FILENAME}")

    if [ "$HTTP_CODE" = "200" ]; then
      echo "$LOG_PREFIX Upload data backup ke Telegram: OK"
      STEP1_OK=1
    else
      echo "$LOG_PREFIX WARNING: Upload data backup GAGAL (HTTP $HTTP_CODE)"
      cat /tmp/tg-backup-response.json 2>/dev/null
    fi
    rm -f /tmp/tg-backup-response.json
  fi

  # retention: hapus backup lokal lebih tua dari 180 hari
  find "$BACKUP_DIR" -name "data-*.tar.gz" -mtime +$RETENTION_DAYS -delete
fi

# ── Step 2: Trigger laporan Excel bulanan (Node yang generate + kirim) ─
echo "$LOG_PREFIX [2/2] Trigger laporan Excel bulanan..."

if [ -z "$CRON_SECRET" ]; then
  echo "$LOG_PREFIX ERROR: CRON_SECRET kosong di .env, skip laporan"
else
  HTTP_CODE=$(curl -s -o /tmp/report-response.json -w "%{http_code}" \
    -X POST "$APP_URL/api/cron/monthly-report" \
    -H "Authorization: Bearer ${CRON_SECRET}")

  if [ "$HTTP_CODE" = "200" ]; then
    echo "$LOG_PREFIX Trigger laporan bulanan: OK"
    cat /tmp/report-response.json
    STEP2_OK=1
  else
    echo "$LOG_PREFIX ERROR: Trigger laporan bulanan GAGAL (HTTP $HTTP_CODE)"
    cat /tmp/report-response.json 2>/dev/null
  fi
  rm -f /tmp/report-response.json
fi

echo "$LOG_PREFIX Selesai. Data backup: $([ $STEP1_OK -eq 1 ] && echo OK || echo GAGAL/SKIP) | Laporan Excel: $([ $STEP2_OK -eq 1 ] && echo OK || echo GAGAL)"

# exit 0 selalu, supaya cron tidak dianggap "job gagal" hanya karena 1 dari 2 step gagal
# cek isi log kalau mau tahu step mana yang bermasalah
exit 0