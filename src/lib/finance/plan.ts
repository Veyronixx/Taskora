import type { Bill, BillCurrency, Transaction } from "@/types";

/** Due date of `bill` in month `ym` (YYYY-MM); day 31 becomes the month's last day. */
export function billDueDate(bill: Pick<Bill, "day">, ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(bill.day, last)).padStart(2, "0")}`;
}

/** YYYY-MM-DD plus `n` days, calendar arithmetic only (no time zone). */
export function addDays(ymdStr: string, n: number): string {
  const d = new Date(`${ymdStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Bills due on `today + 1` that are unpaid for that month and not yet reminded for that date. */
export function billsDueTomorrow(bills: Bill[], today: string): { bill: Bill; due: string }[] {
  const tomorrow = addDays(today, 1);
  const ym = tomorrow.slice(0, 7);
  return bills
    .filter((b) => billDueDate(b, ym) === tomorrow && b.paidMonth !== ym && b.remindedFor !== tomorrow)
    .map((b) => ({ bill: b, due: tomorrow }));
}

/**
 * Entries that say too little to recognise later: no category, or the Shortcut's default title
 * ("Pemasukan"/"Pengeluaran") with no note. Adding either fixes it. Transfers are never flagged.
 */
export function needsReview(t: Transaction): boolean {
  if (t.transferId) return false;
  const defaultTitle = t.title === "Pemasukan" || t.title === "Pengeluaran";
  return !t.categoryId || (defaultTitle && !t.note);
}

const SYMBOL: Record<BillCurrency, string> = { IDR: "Rp ", USD: "$", EUR: "€" };

/** "Rp 1.500.000", "$15.99", "€9,99" — each currency in its usual style. */
export function formatBillAmount(amount: number, currency: BillCurrency = "IDR"): string {
  if (currency === "IDR") return SYMBOL.IDR + Math.round(amount).toLocaleString("id-ID");
  const locale = currency === "USD" ? "en-US" : "de-DE";
  return SYMBOL[currency] + amount.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Rupiah per 1 USD / 1 EUR (ECB reference rate via Frankfurter), with the rate date. */
export interface Rates {
  USD: number;
  EUR: number;
  date: string;
}

/**
 * Rupiah value of a bill: exact for IDR; for USD/EUR today's rate when known, otherwise the Rupiah
 * charged last time; undefined when neither exists.
 */
export function billIdr(b: Pick<Bill, "amount" | "currency" | "lastIdr">, rates?: Rates | null): number | undefined {
  if (!b.currency || b.currency === "IDR") return b.amount;
  const rate = rates?.[b.currency];
  return rate ? Math.round(b.amount * rate) : b.lastIdr;
}

/** Sum of bills in Rupiah, plus the foreign ones that have no Rupiah estimate yet (shown separately). */
export function billsTotal(bills: Bill[], rates?: Rates | null): { idr: number; unknown: string[] } {
  let idr = 0;
  const unknown: string[] = [];
  for (const b of bills) {
    const v = billIdr(b, rates);
    if (v === undefined) unknown.push(formatBillAmount(b.amount, b.currency));
    else idr += v;
  }
  return { idr, unknown };
}

/** Parses "15.99", "15,99" or "1.234,50" into a number with up to 2 decimals. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return NaN;
  const lastSep = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  // A separator followed by 1–2 digits at the end is the decimal mark; every other separator groups thousands.
  const decimal = lastSep >= 0 && t.length - lastSep - 1 <= 2 ? lastSep : -1;
  const whole = (decimal >= 0 ? t.slice(0, decimal) : t).replace(/[.,]/g, "");
  const frac = decimal >= 0 ? t.slice(decimal + 1) : "";
  const n = Number(`${whole || "0"}.${frac || "0"}`);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
