/**
 * Wall-clock calendar date and time in an IANA timezone (e.g. Asia/Jakarta).
 */
export function wallClockInTimeZone(
  timeZone: string,
  d: Date = new Date(),
): { dateStr: string; hour: number; minute: number } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(d);
  const pick = (t: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === t)?.value ?? "";
  const y = pick("year");
  const m = pick("month");
  const day = pick("day");
  const h = parseInt(pick("hour"), 10);
  const min = parseInt(pick("minute"), 10);
  return {
    dateStr: `${y}-${m}-${day}`,
    hour: Number.isFinite(h) ? h : 0,
    minute: Number.isFinite(min) ? min : 0,
  };
}
