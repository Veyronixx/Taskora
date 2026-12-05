import type { Account, Transaction } from "@/types";

export type TimePreset = 7 | 30 | 90 | 180;

export function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function todayYMD(): string {
  return toYMD(new Date());
}

/** Inclusive range ending today: last `days` calendar days. */
export function rangeStartYMD(days: number): string {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  return toYMD(start);
}

export function filterTransactionsInRange(
  txs: Transaction[],
  days: TimePreset,
  accountId: string | "all",
): Transaction[] {
  const startStr = rangeStartYMD(days);
  const endStr = todayYMD();
  return txs.filter((t) => {
    if (t.date < startStr || t.date > endStr) return false;
    if (accountId !== "all" && t.accountId !== accountId) return false;
    return true;
  });
}

export type BarPoint = { label: string; expense: number; key: string };

export function buildExpenseBarData(
  txs: Transaction[],
  days: TimePreset,
  accountId: string | "all",
): BarPoint[] {
  const filtered = filterTransactionsInRange(txs, days, accountId);
  const expenses = filtered.filter((t) => t.type === "expense");
  if (days <= 30) {
    return dailyExpenseBars(expenses, days);
  }
  return weeklyExpenseBars(expenses, days);
}

function dailyExpenseBars(expenses: Transaction[], days: number): BarPoint[] {
  const startStr = rangeStartYMD(days);
  const endStr = todayYMD();
  const out: BarPoint[] = [];
  let cursor = startStr;
  while (cursor <= endStr) {
    const sum = expenses.filter((t) => t.date === cursor).reduce((s, t) => s + t.amount, 0);
    const d = new Date(`${cursor}T12:00:00`);
    out.push({
      key: cursor,
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      expense: sum,
    });
    const nd = new Date(`${cursor}T12:00:00`);
    nd.setDate(nd.getDate() + 1);
    cursor = toYMD(nd);
  }
  return out;
}

function weeklyExpenseBars(expenses: Transaction[], days: number): BarPoint[] {
  const startStr = rangeStartYMD(days);
  const endStr = todayYMD();
  const out: BarPoint[] = [];
  let cursor = startStr;
  let i = 0;
  while (cursor <= endStr) {
    const cDate = new Date(`${cursor}T12:00:00`);
    const weekEnd = new Date(cDate);
    weekEnd.setDate(weekEnd.getDate() + 6);
    let weekEndStr = toYMD(weekEnd);
    if (weekEndStr > endStr) weekEndStr = endStr;
    let sum = 0;
    for (const t of expenses) {
      if (t.date >= cursor && t.date <= weekEndStr) sum += t.amount;
    }
    const c = new Date(`${cursor}T12:00:00`);
    const w = new Date(`${weekEndStr}T12:00:00`);
    const label = `${c.toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}–${w.toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}`;
    out.push({ key: `wk${i}`, label, expense: sum });
    const next = new Date(`${weekEndStr}T12:00:00`);
    next.setDate(next.getDate() + 1);
    cursor = toYMD(next);
    i++;
    if (i > 80) break;
  }
  return out;
}

/** End-of-day total asset: sum of account balances after all txs on or before each day in range (includes prior history). */
export type TotalAssetPoint = { date: string; label: string; total: number };

export function buildTotalAssetSeries(
  transactions: Transaction[],
  accounts: Account[],
  days: TimePreset,
  accountFilter: string | "all",
): TotalAssetPoint[] {
  const rangeStart = rangeStartYMD(days);
  const endStr = todayYMD();

  const ids =
    accountFilter === "all"
      ? accounts.map((a) => a.id)
      : accounts.some((a) => a.id === accountFilter)
        ? [accountFilter]
        : [];

  const sortedTxs = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.id.localeCompare(b.id);
  });

  const bal = new Map<string, number>();
  for (const id of ids) bal.set(id, 0);

  let i = 0;
  while (i < sortedTxs.length && sortedTxs[i].date < rangeStart) {
    const t = sortedTxs[i++];
    if (!ids.includes(t.accountId)) continue;
    const cur = bal.get(t.accountId) ?? 0;
    bal.set(t.accountId, cur + (t.type === "income" ? t.amount : -t.amount));
  }

  const daysList: string[] = [];
  for (let d = new Date(`${rangeStart}T12:00:00`); toYMD(d) <= endStr; d.setDate(d.getDate() + 1)) {
    daysList.push(toYMD(d));
  }

  const points: TotalAssetPoint[] = [];

  for (const dayStr of daysList) {
    while (i < sortedTxs.length && sortedTxs[i].date === dayStr) {
      const t = sortedTxs[i++];
      if (!ids.includes(t.accountId)) continue;
      const cur = bal.get(t.accountId) ?? 0;
      bal.set(t.accountId, cur + (t.type === "income" ? t.amount : -t.amount));
    }
    const total = ids.reduce((s, id) => s + (bal.get(id) ?? 0), 0);
    const d = new Date(`${dayStr}T12:00:00`);
    points.push({
      date: dayStr,
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      total,
    });
  }

  return points;
}
