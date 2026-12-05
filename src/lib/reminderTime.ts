/** Default wall-clock times in the user’s notification timezone (HH:mm 24h). */
export const DEFAULT_DAILY_REMINDER_TIME = "21:00";
export const DEFAULT_DUE_REMINDER_TIME = "09:00";

export function parseReminderTime(raw: string | undefined): { h: number; m: number } | null {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  if (!Number.isInteger(min) || min < 0 || min > 59) return null;
  return { h, m: min };
}

/** Returns valid HH:mm or fallback. */
export function normalizeReminderTimeInput(raw: string | undefined, fallback: string): string {
  const p = parseReminderTime(raw);
  if (!p) return fallback;
  return `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`;
}

/**
 * True if (hour, minute) falls in [target, target + window), capped at end of day.
 * Cron should run at least every 5 minutes; window 20m matches existing daily/due crons.
 */
export function inReminderWindow(
  hour: number,
  minute: number,
  targetH: number,
  targetM: number,
  windowMinutes = 20,
): boolean {
  const now = hour * 60 + minute;
  const start = targetH * 60 + targetM;
  const end = Math.min(start + windowMinutes, 24 * 60);
  return now >= start && now < end;
}
