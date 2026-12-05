import { flushSaveNow } from "@/lib/client/serverSync";
/**
 * Fire-and-forget finance alerts via server (Telegram + Discord per user settings).
 */
export async function notifyFinanceTransaction(params: {
  email: string | null;
  type: "income" | "expense";
  amount: number;
  title: string;
  accountId: string;
  categoryId?: string;
  note?: string;
  /** YYYY-MM-DD */
  date?: string;
}): Promise<void> {
  if (!params.email) return;
  try {
    await fetch("/api/finance-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        email: params.email,
        type: params.type,
        amount: params.amount,
        title: params.title,
        accountId: params.accountId,
        categoryId: params.categoryId,
        note: params.note,
        date: params.date,
      }),
    });
  } catch {
    /* non-blocking */
  }
}

/** Telegram/Discord "bill paid" message; saves first so the server sees the tick. Fire-and-forget. */
export async function notifyBillPaid(email: string | null, billId: string, month: string): Promise<void> {
  if (!email) return;
  try {
    await flushSaveNow();
    await fetch("/api/bill-paid-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, billId, month }),
    });
  } catch {
    /* non-blocking */
  }
}
