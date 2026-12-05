export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayString(): string {
  return formatLocalDate(new Date());
}

export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Previous calendar day in local-date terms (for `YYYY-MM-DD`). */
export function previousCalendarDay(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
}

/**
 * Calendar-day key in the **local** timezone (e.g. WIB if the device is set to Asia/Jakarta).
 * Daily tasks reset when the local date changes (after midnight / 12:00 AM).
 */
export function dailyPeriodKey(d: Date = new Date()): string {
  return formatLocalDate(d);
}

/**
 * Calendar date YYYY-MM-DD in an IANA timezone (e.g. notification timezone).
 * Use for daily-task completion keys so they match server cron (`wallClockInTimeZone`).
 */
export function calendarDateInTimeZone(timeZone: string, d: Date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = fmt.formatToParts(d);
    const pick = (t: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === t)?.value ?? "";
    const y = pick("year");
    const m = pick("month");
    const day = pick("day");
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    /* invalid TZ */
  }
  return formatLocalDate(d);
}

/** Consecutive days ending at the most recent activity (GitHub-style). */
export function computeStreak(completionDays: Set<string>): number {
  if (completionDays.size === 0) return 0;
  const today = todayString();
  let cursor = new Date();
  if (!completionDays.has(today)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let count = 0;
  for (let i = 0; i < 3650; i++) {
    const key = formatLocalDate(cursor);
    if (completionDays.has(key)) {
      count++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return count;
}
