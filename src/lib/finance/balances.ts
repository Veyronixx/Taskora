import type { Account, Transaction } from "@/types";

export function recalculateAccountBalances(accounts: Account[], transactions: Transaction[]): Account[] {
  const map = new Map<string, number>();
  for (const a of accounts) map.set(a.id, 0);
  for (const t of transactions) {
    if (!map.has(t.accountId)) continue;
    const cur = map.get(t.accountId)!;
    if (t.type === "income") map.set(t.accountId, cur + t.amount);
    else map.set(t.accountId, cur - t.amount);
  }
  return accounts.map((a) => ({ ...a, balance: map.get(a.id) ?? a.balance }));
}
