# Taskora — Installation & Configuration Guide

Taskora is a task management + finance tracking web app (Astro + React), with per-user accounts, quick transaction entry via iPhone Shortcuts, Telegram/Discord notifications, automated monthly Excel reports, and automated backups.

This guide is written for beginners — follow it top to bottom, don't skip steps.

---

## Table of Contents

1. [Requirements](#1-requirements)
2. [Clone & Install (Local)](#2-clone--install-local)
3. [Environment Variable Configuration](#3-environment-variable-configuration)
4. [Run Locally](#4-run-locally)
5. [Deploy to a VPS (Production)](#5-deploy-to-a-vps-production)
6. [Nginx + HTTPS Setup](#6-nginx--https-setup)
7. [Run as a Service (systemd)](#7-run-as-a-service-systemd)
8. [Creating User Accounts (Invite Flow)](#8-creating-user-accounts-invite-flow)
9. [Optional Feature: Telegram Bots](#9-optional-feature-telegram-bots)
10. [Optional Feature: iPhone Shortcuts](#10-optional-feature-iphone-shortcuts)
11. [Monthly Backup + Excel Report Automation](#11-monthly-backup--excel-report-automation)
12. [Updating the App After Changes](#12-updating-the-app-after-changes)
13. [Troubleshooting](#13-troubleshooting)
14. [Security — READ THIS BEFORE GOING PUBLIC](#14-security--read-this-before-going-public)

---

## 1. Requirements

Before starting, make sure you have:

| Requirement | Minimum version | Check with |
|---|---|---|
| Node.js | 18.20+ or 20+ | `node -v` |
| npm | bundled with Node | `npm -v` |
| Git | any | `git --version` |

If Node.js isn't installed, get it from [nodejs.org](https://nodejs.org) (pick the LTS version).

For production deployment, you'll also need:
- A Linux VPS (Ubuntu 22.04/24.04 recommended)
- A domain that can be pointed (DNS) to the VPS
- SSH access to the VPS

---

## 2. Clone & Install (Local)

```bash
git clone https://github.com/Veyronixx/Taskora.git
cd Taskora
npm install
```

If `npm install` fails or is slow:
```bash
npm cache clean --force
npm install
```

---

## 3. Environment Variable Configuration

The app needs a `.env` file in the root folder — this file is **not in the repo** (intentional, since it holds secrets).

Create it:
```bash
cp .env.example .env
```

Fill in `.env`:

```env
# ── Required ──────────────────────────────────────
# Long random string used to sign session cookies (never share this)
# Required: login is disabled if this is empty
TASKORA_PASSWORD=replace_with_a_long_random_string

SESSION_SECRET=replace_with_a_random_string_at_least_32_chars

# Emails allowed to have an account, comma-separated if more than one.
# Each email still needs to be invited and set its own password — see section 8.
ALLOWED_EMAILS=your_email@gmail.com

# Secret used to authorize cron requests (reminders, monthly report/backup)
CRON_SECRET=replace_with_another_random_string

# ── Optional — Telegram notifications ────────────
TELEGRAM_BOT_TOKEN=

# ── Optional — dedicated backup bot ──────────────
BACKUP_BOT_TOKEN=
BACKUP_CHAT_ID=

# ── Optional — self-service Telegram Chat ID lookup ──
# See section 9.3. Needed only if you want users to fetch their own
# Chat ID via a button in the dashboard instead of asking you for it.
TELEGRAM_WEBHOOK_SECRET=
PUBLIC_TELEGRAM_BOT_USERNAME=

# ── Server ────────────────────────────────────────
PORT=4321
```

**How to generate a secure random string** (for `SESSION_SECRET`, `CRON_SECRET`, `TELEGRAM_WEBHOOK_SECRET`):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Run it once per variable — never reuse the same value across different secrets.

⚠️ **NEVER** commit `.env` to Git or share its contents in a screenshot. See [Security](#14-security--read-this-before-going-public) before making the repo public.

> **Important:** `TASKORA_PASSWORD` must be set to a long random string. If it is empty, login is disabled and your data is not protected. It is also the fallback password for allowed emails that have not registered yet; normal users create their own password through the invite flow in [section 8](#8-creating-user-accounts-invite-flow).

---

## 4. Run Locally

```bash
npm run dev
```

The app is now running at `http://localhost:4321`, but **no account exists yet**. Jump to [section 8](#8-creating-user-accounts-invite-flow) to create your first login, then come back here.

To build and test the production build locally:
```bash
npm run build
npm run preview
```

---

## 5. Deploy to a VPS (Production)

### 5.1 Prepare the VPS

SSH into the VPS, then install Node.js:
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx certbot python3-certbot-nginx
```

Check versions:
```bash
node -v
npm -v
```

### 5.2 Create a dedicated user (recommended — don't run as root)

```bash
sudo adduser deploy
sudo usermod -aG sudo deploy
su - deploy
```

### 5.3 Clone & build on the VPS

```bash
sudo mkdir -p /var/www
sudo chown deploy:deploy /var/www
cd /var/www
git clone https://github.com/Veyronixx/Taskora.git
cd Taskora
npm install
npm run build
```

### 5.4 Create `.env` on the VPS

```bash
nano .env
```
Fill it in the same way as [step 3](#3-environment-variable-configuration), **but generate fresh secret values specifically for production** — never reuse your local `.env` values here.

Save (`Ctrl+O`, Enter, `Ctrl+X`).

### 5.5 Lock down file permissions

```bash
chmod 600 /var/www/Taskora/.env
chmod 700 /var/www/Taskora/data
```
This prevents other users on a shared VPS from reading your secrets or financial data. Once the `data/_auth/` folder exists (created automatically the first time you generate an invite), lock it down too:
```bash
chmod 700 /var/www/Taskora/data/_auth
```

---

## 6. Nginx + HTTPS Setup

### 6.1 Point your DNS

In your domain provider's panel, create a DNS record:
```
Type: A
Name: app (or another subdomain)
Value: <your VPS IP>
```
Wait a few minutes for propagation (check with `ping app.yourdomain.com`).

### 6.2 Configure Nginx

```bash
sudo nano /etc/nginx/sites-available/taskora
```

Content:
```nginx
server {
    listen 80;
    server_name app.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Enable it:
```bash
sudo ln -s /etc/nginx/sites-available/taskora /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 6.3 Enable HTTPS (free, auto-renewing)

```bash
sudo certbot --nginx -d app.yourdomain.com
```
Follow the prompts (email, agree to terms). Certbot configures HTTPS automatically.

Test auto-renewal:
```bash
sudo certbot renew --dry-run
```

---

## 7. Run as a Service (systemd)

So the app restarts automatically on crash or server reboot.

```bash
sudo nano /etc/systemd/system/taskora.service
```

Content (adjust path and user):
```ini
[Unit]
Description=Taskora App
After=network.target

[Service]
Type=simple
User=deploy
WorkingDirectory=/var/www/Taskora
EnvironmentFile=/var/www/Taskora/.env
ExecStart=/usr/bin/node ./dist/server/entry.mjs
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start it:
```bash
sudo systemctl daemon-reload
sudo systemctl enable taskora
sudo systemctl start taskora
sudo systemctl status taskora
```

Check logs if something's wrong:
```bash
journalctl -u taskora -f
```

Open `https://app.yourdomain.com` in a browser — you'll be redirected to `/login`, but there's no account yet. Continue to the next section.

---

## 8. Creating User Accounts (Invite Flow)

Taskora has no public sign-up page. An admin (you, with SSH access) invites each person by email; they set their own password.

### 8.1 Add the email to the allowlist

```bash
nano /var/www/Taskora/.env
```
Add the email to `ALLOWED_EMAILS` (comma-separated), then:
```bash
sudo systemctl restart taskora
```

### 8.2 Generate an invite link

```bash
cd /var/www/Taskora
node scripts/generate-invite.mjs their_email@example.com https://app.yourdomain.com
```

This prints a one-time link valid for 24 hours, e.g.:
```
https://app.yourdomain.com/register?email=their_email%40example.com&token=a1b2c3...
```

Send this link to them **out-of-band** (Telegram, WhatsApp, etc.) — never over email or any channel where it could be intercepted, since anyone with the link and the matching email can claim the account.

### 8.3 What happens when they open the link

They land on `/register`, enter a password (minimum 10 characters), and submit. The server:
1. Validates the invite token (correct email, not expired, not already used)
2. Hashes the password (`scrypt` + a random salt) and stores it
3. Generates a personal iPhone Shortcut token for that email
4. Shows both a success message and the Shortcut token once on screen (they should copy it if they plan to use Shortcuts — it can't be shown again after the page is closed, but can be regenerated later)

They're then redirected to `/login` to sign in with their new password.

### 8.4 If someone loses their password

There's no self-service "forgot password" yet. Repeat steps 8.1–8.2 to issue a new invite for that email (the invite endpoint requires an email that doesn't already have a password set, so if one exists you'd need to manually remove that entry first — see [Troubleshooting](#13-troubleshooting)).

---

## 9. Optional Feature: Telegram Bots

Taskora can use up to **two separate Telegram bots**:
- **Main bot** (`TELEGRAM_BOT_TOKEN`) — sends reminders and transaction notifications to each user, only if they've enabled it in their own Account Settings
- **Backup bot** (`BACKUP_BOT_TOKEN` / `BACKUP_CHAT_ID`) — always receives the monthly data backup and Excel report, as an archive independent of per-user settings

You can set up just one, both, or neither — these are all optional.

### 9.1 Create a bot

1. Open Telegram, message **@BotFather**
2. Send `/newbot`, follow the prompts
3. Copy the token it gives you → put it in `.env` (`TELEGRAM_BOT_TOKEN` for the main bot, or `BACKUP_BOT_TOKEN` if setting up a second bot for backups)
4. Note the bot's **username** too (ends in `_bot`) — you'll need it for section 9.3

Repeat once more if you want a separate backup bot.

### 9.2 Get a Chat ID manually (admin / backup bot)

This is what you'll use for `BACKUP_CHAT_ID`, or for your own main-bot Chat ID before self-service is set up:

1. Start a chat with the bot, tap **Start**
2. Visit in a browser (replace `TOKEN`):
   `https://api.telegram.org/botTOKEN/getUpdates`
3. Send any message to the bot, then refresh that page
4. Find `"chat":{"id":123456789` → that's the Chat ID

### 9.3 Self-service Chat ID for other users (recommended)

Instead of every user asking you for their Chat ID, they can fetch it themselves via a button in the dashboard, powered by a Telegram webhook.

**Set up the webhook secret** in `.env`:
```env
TELEGRAM_WEBHOOK_SECRET=<generate with the command from section 3>
PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_username_without_at_sign
```
Rebuild and restart after editing `.env`:
```bash
npm run build
sudo systemctl restart taskora
```

**Register the webhook with Telegram** (run once):
```bash
cd /var/www/Taskora
curl -X POST "https://api.telegram.org/bot$(grep '^TELEGRAM_BOT_TOKEN=' .env | cut -d= -f2)/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"https://app.yourdomain.com/api/telegram/webhook\",\"secret_token\":\"$(grep '^TELEGRAM_WEBHOOK_SECRET=' .env | cut -d= -f2)\"}"
```
Should respond with `{"ok":true,"result":true,...}`.

**Verify it's registered:**
```bash
curl "https://api.telegram.org/bot$(grep '^TELEGRAM_BOT_TOKEN=' .env | cut -d= -f2)/getWebhookInfo"
```
`"url"` must show your webhook URL, and `"last_error_message"` should be empty.

Now, in the dashboard, Account → Settings → Telegram shows an "Open Telegram bot" button. Tapping it opens the bot chat; tapping **Start** makes the bot reply instantly with the user's Chat ID, which they paste back into the Chat ID field.

> ⚠️ Once a webhook is registered, `getUpdates` (used in 9.2) stops working for that bot — Telegram only allows one delivery method at a time. To switch back: `curl "https://api.telegram.org/bot<TOKEN>/deleteWebhook"`.

### 9.4 Enable reminder cron jobs

```bash
sudo crontab -e
```

Add (runs every 5 minutes):
```cron
*/5 * * * * curl -sS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://app.yourdomain.com/api/cron/daily-reminders >/dev/null 2>&1
*/5 * * * * curl -sS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://app.yourdomain.com/api/cron/due-reminders >/dev/null 2>&1
*/5 * * * * curl -sS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://app.yourdomain.com/api/cron/custom-task-reminders >/dev/null 2>&1
```
Replace `YOUR_CRON_SECRET` with the value of `CRON_SECRET` in `.env`.

> The monthly report + backup cron job is set up separately in [section 11](#11-monthly-backup--excel-report-automation) — don't add it here.

---

## 10. Optional Feature: iPhone Shortcuts

For quick transaction entry from an iPhone without opening the browser. Each user has their **own** Shortcut token, generated automatically during registration (section 8.3) or anytime after from the dashboard.

### 10.1 Get or regenerate a token

- **New user:** shown once right after completing registration.
- **Lost it / need a new one:** log in, go to Account → Settings → **iPhone Shortcut token** → click Generate/Regenerate. This immediately invalidates the previous token.
- **Admin CLI (rescue option):** `node scripts/generate-shortcut-token.mjs their_email@example.com`

### 10.2 Available endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/shortcut/accounts` | fetch the list of account names |
| `GET /api/shortcut/categories?type=income` or `expense` | fetch categories filtered by type |
| `POST /api/shortcut/transaction` | save a new transaction |

All endpoints require this header:
```
x-shortcut-token: <the user's personal token>
```
The server identifies which user's data to read/write purely from the token — there's no separate email parameter needed.

### 10.3 Example request body for saving a transaction

```json
{
  "type": "expense",
  "amount": 25000,
  "title": "Lunch",
  "accountName": "Cash",
  "categoryName": "Food",
  "note": "optional"
}
```

`accountName` and `categoryName` must **match exactly** (case-insensitive) the names that already exist in that user's Taskora dashboard. If they don't match, the server responds with an error listing the valid names.

### 10.4 Setting it up in the iOS Shortcuts app

1. Create a new Shortcut
2. Add **"Choose from Menu"** to pick Income/Expense — store the result (lowercase `income`/`expense`) in a variable
3. Add **"Get Contents of URL"** (GET) to the categories endpoint, using that variable in the URL
4. Add **"Choose from List"** to pick a category from the fetch result
5. Repeat the same pattern for accounts (`/api/shortcut/accounts`)
6. Use **"Ask for Input"** for amount, title, and note
7. Finally, **"Get Contents of URL"** (POST) to `/api/shortcut/transaction` with the JSON body above

> Every value in the URL/body must be inserted as a **variable** (tap the variable picker), never typed as plain literal text — this is the single most common source of setup errors.

---

## 11. Monthly Backup + Excel Report Automation

Runs once a month, does two things, and sends both results to the backup bot on Telegram:
1. Backs up the entire `data/` folder (including `data/_auth/`) as a `.tar.gz`
2. Triggers monthly Excel report generation for every user

### 11.1 Create the script

```bash
mkdir -p /var/www/Taskora/scripts
nano /var/www/Taskora/scripts/monthly-backup.sh
```

```bash
#!/bin/bash
# Taskora — monthly data backup + Excel report trigger, both sent to the Backup Bot
set -uo pipefail

APP_DIR="/var/www/Taskora"
DATA_DIR="$APP_DIR/data"
BACKUP_DIR="/var/backups/taskora"
ENV_FILE="$APP_DIR/.env"
DATE=$(date +%Y-%m-%d)
RETENTION_DAYS=180
LOG_PREFIX="[taskora-monthly-backup]"

echo "$LOG_PREFIX Starting: $DATE"

if [ ! -f "$ENV_FILE" ]; then
  echo "$LOG_PREFIX ERROR: $ENV_FILE not found, aborting"
  exit 1
fi

BACKUP_BOT_TOKEN=$(grep -E '^BACKUP_BOT_TOKEN=' "$ENV_FILE" | cut -d '=' -f2-)
BACKUP_CHAT_ID=$(grep -E '^BACKUP_CHAT_ID=' "$ENV_FILE" | cut -d '=' -f2-)
CRON_SECRET=$(grep -E '^CRON_SECRET=' "$ENV_FILE" | cut -d '=' -f2-)
APP_URL=$(grep -E '^APP_URL=' "$ENV_FILE" | cut -d '=' -f2-)
APP_URL="${APP_URL:-http://127.0.0.1:4321}"

STEP1_OK=0
STEP2_OK=0

# ── Step 1: back up raw data (.tar.gz, includes data/_auth) → Telegram ──
echo "$LOG_PREFIX [1/2] Backing up data..."
mkdir -p "$BACKUP_DIR"

if [ ! -d "$DATA_DIR" ] || [ -z "$(ls -A "$DATA_DIR" 2>/dev/null)" ]; then
  echo "$LOG_PREFIX WARNING: $DATA_DIR is empty/missing, skipping data backup"
else
  FILENAME="data-$DATE.tar.gz"
  tar -czf "$BACKUP_DIR/$FILENAME" -C "$APP_DIR" data
  echo "$LOG_PREFIX Local backup created: $BACKUP_DIR/$FILENAME ($(du -h "$BACKUP_DIR/$FILENAME" | cut -f1))"

  if [ -z "$BACKUP_BOT_TOKEN" ] || [ -z "$BACKUP_CHAT_ID" ]; then
    echo "$LOG_PREFIX WARNING: BACKUP_BOT_TOKEN/BACKUP_CHAT_ID missing in .env, skipping upload (local backup is still safe)"
  else
    HTTP_CODE=$(curl -s -o /tmp/tg-backup-response.json -w "%{http_code}" \
      -X POST "https://api.telegram.org/bot${BACKUP_BOT_TOKEN}/sendDocument" \
      -F "chat_id=${BACKUP_CHAT_ID}" \
      -F "caption=Data backup - ${DATE}" \
      -F "document=@${BACKUP_DIR}/${FILENAME}")

    if [ "$HTTP_CODE" = "200" ]; then
      echo "$LOG_PREFIX Data backup uploaded to Telegram: OK"
      STEP1_OK=1
    else
      echo "$LOG_PREFIX WARNING: Data backup upload FAILED (HTTP $HTTP_CODE)"
      cat /tmp/tg-backup-response.json 2>/dev/null
    fi
    rm -f /tmp/tg-backup-response.json
  fi

  find "$BACKUP_DIR" -name "data-*.tar.gz" -mtime +$RETENTION_DAYS -delete
fi

# ── Step 2: trigger the monthly Excel report for all users ────
echo "$LOG_PREFIX [2/2] Triggering monthly Excel report..."

if [ -z "$CRON_SECRET" ]; then
  echo "$LOG_PREFIX ERROR: CRON_SECRET missing in .env, skipping report"
else
  HTTP_CODE=$(curl -s -o /tmp/report-response.json -w "%{http_code}" \
    -X POST "$APP_URL/api/cron/monthly-report" \
    -H "Authorization: Bearer ${CRON_SECRET}")

  if [ "$HTTP_CODE" = "200" ]; then
    echo "$LOG_PREFIX Monthly report trigger: OK"
    cat /tmp/report-response.json
    STEP2_OK=1
  else
    echo "$LOG_PREFIX ERROR: Monthly report trigger FAILED (HTTP $HTTP_CODE)"
    cat /tmp/report-response.json 2>/dev/null
  fi
  rm -f /tmp/report-response.json
fi

echo "$LOG_PREFIX Done. Data backup: $([ $STEP1_OK -eq 1 ] && echo OK || echo FAILED/SKIPPED) | Excel report: $([ $STEP2_OK -eq 1 ] && echo OK || echo FAILED)"

# always exit 0 so cron doesn't treat a single failed step as a total job failure —
# check the log to see which step actually had a problem
exit 0
```

> Note `set -uo pipefail` (not `-euo pipefail`) — intentional, so a failure in step 1 doesn't prevent step 2 from running.

### 11.2 Make it executable and test it

```bash
chmod +x /var/www/Taskora/scripts/monthly-backup.sh
sudo /var/www/Taskora/scripts/monthly-backup.sh
```

### 11.3 Schedule it

```bash
sudo crontab -e
```
```cron
0 8 1 * * /var/www/Taskora/scripts/monthly-backup.sh >> /var/log/taskora-monthly-backup.log 2>&1
```
Runs on the 1st of every month at 08:00.

### 11.4 Manual export from the dashboard

You don't have to wait for the monthly cron — each user has an **Export Excel** button directly in their Finance Dashboard that downloads the current month's report on demand.

---

## 12. Updating the App After Changes

On your local machine:
```bash
git add .
git commit -m "Describe your change"
git push
```

On the **VPS**:
```bash
cd /var/www/Taskora
git pull
npm install
npm run build
sudo systemctl restart taskora
```

---

## 13. Troubleshooting

| Symptom | Likely cause | Check with |
|---|---|---|
| `502 Bad Gateway` | Service isn't running | `sudo systemctl status taskora` |
| Login fails for everyone | `SESSION_SECRET` missing/changed, invalidating all sessions | Check `.env`, restart the service |
| A specific user can't log in | Email not in `ALLOWED_EMAILS`, or wrong password, or they never completed registration | `grep ALLOWED_EMAILS .env`; check `data/_auth/credentials.json` for their email |
| `/register` redirects to `/login` | `/register` missing from the auth-gate skip list | Check `shouldSkipAuthGate()` in `src/middleware.ts` includes `pathname === "/register"` |
| Invite link says "invalid, expired, or already used" | Token expired (24h), already consumed, or that email already has a password | Generate a fresh invite: `node scripts/generate-invite.mjs <email>` |
| HTTPS certificate fails | DNS hasn't propagated to the VPS yet | `ping app.yourdomain.com` |
| `git push` rejected | Remote has new commits | `git pull --rebase`, then push again |
| Shortcut error `Unauthorized` | Wrong/missing/revoked personal token | Regenerate from Account → Settings, or `node scripts/generate-shortcut-token.mjs <email>` |
| Shortcut error `429` / rate limited | Too many requests in a short window | Wait a minute, or restart the service to reset the in-memory counter |
| Category/account "not found" in Shortcut | Name doesn't match exactly | Check spelling in the dashboard — the error response lists valid names |
| Telegram bot doesn't reply to `/start` | Webhook not registered | `curl .../getWebhookInfo` — if `"url"` is empty, run the `setWebhook` command from [9.3](#93-self-service-chat-id-for-other-users-recommended) |
| Data not saving | `data/` folder permission issue | `ls -la data/`, check ownership |
| Build fails with "Identifier already declared" | Duplicate import line after a manual edit | Check the top of the file for two `import` lines pulling from the same module |

Always check the logs before guessing:
```bash
journalctl -u taskora -n 100 --no-pager
```

---

## 14. Security — READ THIS BEFORE GOING PUBLIC

- **Never** commit `.env` to Git, or share its contents in a screenshot or message.
- **Never** reuse the same secret value between local and production.
- A user's Shortcut token is equivalent to a key into their financial data — treat it like a password.
- Set correct file permissions (see [5.5](#55-lock-down-file-permissions)):
  ```bash
  chmod 600 /var/www/Taskora/.env
  chmod 700 /var/www/Taskora/data
  chmod 700 /var/www/Taskora/data/_auth
  ```
- Back up the `data/` folder regularly — see [section 11](#11-monthly-backup--excel-report-automation) for the automated version, or manually:
  ```bash
  cp -r /var/www/Taskora/data /backup/data-$(date +%Y%m%d)
  ```
- **Before making the repo public**, check whether `.env` was ever committed in the past (a `.gitignore` entry does NOT clean up history):
  ```bash
  git log --all --full-history -- .env
  ```
  If this returns any commits, **do not publish the repo as-is** — the secrets are permanently in Git history even if the file is deleted now. You'd need `git filter-repo` (or a fresh repo) before it's safe to publish, plus rotate every secret that was ever exposed.
- Also verify no personal email, domain, or token is hardcoded anywhere in the source:
  ```bash
  grep -rn "@gmail.com\|@yourdomain" src/
  ```
- Run `npm audit` before publishing and address any `high`/`critical` findings:
  ```bash
  npm audit
  ```
- Invite links are single-use and expire after 24 hours, but are still sensitive while active — always share them out-of-band (Telegram/WhatsApp), never over public/unencrypted channels.
- Login, registration, and Shortcut endpoints are rate-limited (see the table in the README's Architecture section) — this resets whenever the service restarts, since it's stored in memory rather than a database.

---

If a step fails or is confusing, open an [Issue](../../issues) in this repo with:
1. The command you ran
2. The full error message
3. The output of `journalctl -u taskora -n 50 --no-pager`
