# Taskora

[Bahasa Indonesia](./README.id.md)

![Dashboard hari ini](docs/dashboard.png)

![Cashflow](docs/finance.png)

*Screenshots use sample data.*

A self-hosted web dashboard for managing personal tasks and cashflow. Includes automatic monthly Excel reports and backups. Can optionally be connected to iPhone Shortcuts as an additional input method.

For installation steps, see [install.md](./install.md). This document explains **what the app does and how the system works**.

---

## What it does

Taskora is a web dashboard for managing **tasks** and **finances (cashflow)** in one place:

- **Task Dashboard** — manage a task list, automatic reminders to Telegram/Discord (daily, due-tomorrow, custom)
- **Finance Dashboard** — record income/expense transactions per account, manage categories, view balances & history, filter by type/time range
- **Automated financial reports** — export to Excel anytime (button in the dashboard), or automatically delivered every month via Telegram, complete with KPI cards and charts
- **Automatic backups** — data is backed up monthly with no manual action required

> Besides the browser, Taskora can also be connected to **iPhone Shortcuts** for logging transactions without opening the dashboard — optional, described in the [Additional Feature](#additional-feature-iphone-shortcuts) section below.

---

## Tech Stack

| Layer | Technology | Why it was chosen |
|---|---|---|
| Framework | Astro (Node adapter, SSR mode) | SSR is required because there's per-request auth middleware and server-side API routes |
| Interactive UI | React (islands, not a full SPA) | Only the finance/task dashboards need heavy interactivity; other pages stay pure Astro (lighter) |
| Styling | Tailwind CSS | Utility-first, consistent with design tokens without a separate CSS file per component |
| State management | Zustand | Lighter than Redux for client state that needs to sync to the server |
| Storage | Per-user JSON file (`data/*.json`) | Small scale (personal / a handful of users) — avoids the overhead of setting up a database for this need |
| Auth | Custom session cookie (HMAC-signed) | Requirements are simple (per-user passwords via invite, email allowlist) — a custom implementation has a smaller attack surface than a full auth library for a use case this simple |
| Excel generation | `exceljs` | The most mature library for generating `.xlsx` from Node, with full support for styling/formulas/currency formats |
| Chart rendering | `chartjs-node-canvas` | Familiar Chart.js API, renders server-side to PNG without needing a headless browser (lighter than Puppeteer) |
| Notifications & backup delivery | Telegram Bot API | Free, no extra infrastructure, native support for sending files via `sendDocument` |
| Deployment | Linux VPS + systemd + Nginx + Certbot | Full control, low cost; systemd for process supervision (auto-restart), Nginx as reverse proxy + TLS termination |

---

## Architecture / Data Flow

### System diagram (high-level)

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
                          │  └────────┬────────┘  │  (sends files/messages)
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

**Core principle:** `data/<email>.json` is the **single source of truth**. The dashboard, Shortcut integration, Excel reports, and backups all read/write the same file — there's no cache or separate data copy, so there's no sync issue between features.

### Authentication flow

1. The user logs in with an email (must be in `ALLOWED_EMAILS`) and their own password, set through an invite link (`TASKORA_PASSWORD` is only a fallback for allowed emails that have not registered yet)
2. The server generates a session token (HMAC-signed, custom implementation in `session.ts`, not an external JWT library) and stores it as a cookie
3. `middleware.ts` checks this cookie on every page request (not API routes) — if invalid, it redirects to `/login`
4. `/api/*` endpoints don't go through this auth middleware — each endpoint has its own protection (session for the dashboard API, a separate static token for the Shortcut API)

**Why two different auth systems (session vs. token)?** The dashboard is used by a human through a browser (needs a session that persists automatically). The Shortcut integration is used via automation (it can't "log in" and store a cookie), so it needs a static token saved once in the Shortcut's configuration.

### Transaction input flow

Transactions come in through the form in the Finance Dashboard (browser) and are saved to `data/<email>.json`:
```
User fills out the form on /finance
    → POST /api/save (Zustand store, debounced 300ms)
    → Written to data/<email>.json
```

There's also an alternative path via iPhone Shortcuts — described in [Additional Feature: iPhone Shortcuts](#additional-feature-iphone-shortcuts) below. Both paths write to the same file, so they always stay in sync with the dashboard.

### Monthly Excel report flow

```
Trigger: click "Export Excel" in the dashboard  OR  cron on the 1st at 08:00
    → GET /api/reports/monthly  or  POST /api/cron/monthly-report
    → Read data/<email>.json → filter transactions for that month
    → Compute metrics (total income/expense, net, top categories, etc.) in Node
    → Render 3 charts (Pie, Column, Line) → PNG via chartjs-node-canvas
    → Assemble the workbook (exceljs): Dashboard + Transactions + Categories + Accounts + Summary
    → Manual: browser downloads the file
    → Cron: sent to Telegram bots (user notification bot + backup bot)
```

**Why are the charts PNG images instead of native Excel charts?** A `.xlsx` template with native charts (built with openpyxl) was tried first, but it turned out `exceljs` **strips out all charts** when a file is opened and re-saved through it. Since this report is a snapshot/archive (not a template that's continuously edited live), rendering charts as static images turned out to be the more stable solution.

### Monthly backup flow

```
Cron on the 1st at 08:00 → scripts/monthly-backup.sh
    → [1] tar the data/ folder → send to the Backup Bot on Telegram
    → [2] trigger the Excel report endpoint (see flow above)

Local retention (VPS): backup files auto-deleted after 180 days
Telegram retention: none (kept permanently in the chat, doesn't use VPS storage)
```

### Why a JSON file instead of a database?

This app is designed for small scale (personal / a handful of users), where the complexity of setting up a database (migrations, connection pooling, a separate backup strategy) isn't worth it for this need.

**Trade-offs acknowledged:**
- Simple to deploy & back up (just copy the file)
- No external database dependency
- Not suitable for many users writing to the same file concurrently (possible race condition — see Known Limitations)
- No complex queries (all filtering/aggregation happens in Node's memory, not at the storage layer)

---

## Folder Structure (key parts)

```
src/
├── pages/
│   ├── api/
│   │   ├── auth/           # login, logout, status
│   │   ├── shortcut/       # accounts, categories, transaction (for iPhone)
│   │   ├── reports/        # generates the Excel report
│   │   └── cron/           # reminders, monthly-report (called by crontab)
│   ├── login.astro
│   ├── dashboard.astro     # task dashboard
│   └── finance.astro       # finance dashboard
├── components/
│   └── finance/            # FinanceDashboard.tsx, add-transaction/account modals
├── lib/
│   ├── server/              # server-only logic: auth, session, rate limit, excel report, telegram
│   ├── finance/              # default categories, formatting
│   └── taskState.ts          # normalize & migrate data structure
├── store/
│   └── useAppStore.ts        # Zustand store (client state + sync to server)
└── middleware.ts              # auth gate for HTML pages

scripts/
└── monthly-backup.sh          # backs up data + triggers the report (run via crontab)

data/                           # per-user JSON (git-ignored, DO NOT commit)
```

---

## Additional Feature: iPhone Shortcuts

> This is a complementary feature, not the primary way to use Taskora — the web dashboard remains the main place to manage tasks and finances. This feature is for anyone who wants to log transactions faster without opening a browser, e.g. straight from the Lock Screen or Siri.

If you use an iPhone, Taskora can be connected to the **Shortcuts app** to log a transaction in a few taps, syncing straight to the same dashboard.

```
Shortcuts app → choose Income/Expense
    → GET /api/shortcut/categories?type=...   (fetch categories for that type)
    → GET /api/shortcut/accounts               (fetch the list of accounts)
    → POST /api/shortcut/transaction            (sends categoryName + accountName
                                                  as plain text; the server resolves
                                                  them into categoryId/accountId)
    → Written to data/<email>.json (the same file as the dashboard)
```

Full setup (creating the endpoint, the token, and the steps in the Shortcuts app) is in [install.md](./install.md#9-optional-feature-iphone-shortcut).

---

## Environment Variables

See [`.env.example`](./.env.example) for the full list and an explanation of each variable.

---

## Contributing / Development

```bash
git clone <repo-url>
cd Taskora
npm install
cp .env.example .env    # fill in as needed
npm run dev
```

Sample data structure can be seen directly in `data/*.json` after the first login (the file is created automatically).

---

## Known Limitations

- `TASKORA_PASSWORD` still works for allowed emails that have not registered, so keep it long, random and private
- JSON file storage isn't suited for many concurrent users (a race condition is possible if two requests write to the same file nearly simultaneously)
- No per-category budget feature yet (which is why the Excel report has no Budget sheet)
- Rate limiting is in-memory per instance — it resets when the service restarts


## Credits

Originally based on [almoce/Taskflow](https://github.com/almoce/Taskflow), since largely rewritten.

## License

[MIT](./LICENSE)
