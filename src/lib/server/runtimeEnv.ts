/**
 * Read secrets from `.env` in Astro/Vite server code.
 *
 * **Important:** Vite only injects values when `import.meta.env` is accessed with
 * **static** property names. Dynamic `meta[key]` does not work — auth would stay disabled.
 */
export function serverEnv(key: string): string | undefined {
  let fromVite: string | undefined;
switch (key) {
  case "TASKFLOW_PASSWORD":
    fromVite = import.meta.env.TASKFLOW_PASSWORD;
    break;
  case "SESSION_SECRET":
    fromVite = import.meta.env.SESSION_SECRET;
    break;
  case "ALLOWED_EMAILS":
    fromVite = import.meta.env.ALLOWED_EMAILS;
    break;
  case "TELEGRAM_BOT_TOKEN":
    fromVite = import.meta.env.TELEGRAM_BOT_TOKEN;
    break;
  case "CRON_SECRET":
    fromVite = import.meta.env.CRON_SECRET;
    break;
  case "SHORTCUT_TOKEN":
    fromVite = import.meta.env.SHORTCUT_TOKEN;
    break;
  default:
    fromVite = undefined;
}
  if (typeof fromVite === "string" && fromVite.length > 0) return fromVite;
  if (typeof process !== "undefined" && process.env[key]) {
    return process.env[key];
  }
  return undefined;
}
