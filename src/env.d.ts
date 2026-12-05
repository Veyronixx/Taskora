/// <reference path="../.astro/types.d.ts" />

interface ImportMetaEnv {
  readonly TASKFLOW_PASSWORD?: string;
  readonly SESSION_SECRET?: string;
  readonly ALLOWED_EMAILS?: string;
  readonly TELEGRAM_BOT_TOKEN?: string;
  readonly CRON_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
