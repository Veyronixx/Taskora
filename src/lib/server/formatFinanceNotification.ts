/** Aligned block for Telegram / Discord (no emoji). */
export function formatFinanceNotificationBlock(params: {
  typeLabel: "Income" | "Expense";
  accountName: string;
  amount: number;
  title: string;
  categoryLabel: string;
  note: string;
  /** YYYY-MM-DD */
  transactionDate: string;
}): string {
  const amt = Math.round(Math.abs(params.amount));
  const amountStr = `Rp ${amt.toLocaleString("id-ID")}`;
  const note = params.note.trim() || "-";
  const dateLine = buildDateLine(params.transactionDate);

  const lines = [
    "FINANCE UPDATE",
    "",
    padLabel("Type", params.typeLabel),
    padLabel("Account", params.accountName),
    padLabel("Amount", amountStr),
    padLabel("Title", params.title),
    padLabel("Category", params.categoryLabel),
    padLabel("Note", note),
    padLabel("Date", dateLine),
    "",
    padLabel("Status", "Transaction saved"),
  ];
  return lines.join("\n");
}

function padLabel(key: string, value: string): string {
  const k = `${key}      `.slice(0, 10);
  return `${k}: ${value}`;
}

/** Transaction calendar date + current wall-clock time (when notify runs). */
function buildDateLine(ymd: string): string {
  const tx = new Date(ymd + "T12:00:00");

  const datePart = Number.isNaN(tx.getTime())
    ? ymd
    : new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(tx);

  const timePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());

  return `${datePart}, ${timePart} WIB`;
}

/** Same layout as FINANCE UPDATE, for a bill ticked as paid on the Plan page. */
export function formatBillPaidBlock(params: {
  name: string;
  /** e.g. "$20.00" or "Rp 1.500.000" */
  amount: string;
  /** Rupiah estimate for USD/EUR bills, e.g. "≈ Rp 367.220 (ECB rate)" */
  inRupiah?: string;
  /** YYYY-MM */
  period: string;
  /** YYYY-MM-DD */
  dueDate: string;
  /** YYYY-MM-DD */
  nextDue: string;
}): string {
  const lines = [
    "BILL PAID",
    "",
    padLabel("Bill", params.name),
    padLabel("Amount", params.amount),
    ...(params.inRupiah ? [padLabel("In Rupiah", params.inRupiah)] : []),
    padLabel("Period", formatMonth(params.period)),
    padLabel("Due date", formatDay(params.dueDate)),
    padLabel("Paid on", buildDateLine(todayJakarta())),
    padLabel("Next due", formatDay(params.nextDue)),
    "",
    padLabel("Status", "Marked as paid"),
  ];
  return lines.join("\n");
}

function formatDay(ymd: string): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "long", year: "numeric" }).format(
    new Date(ymd + "T12:00:00"),
  );
}

function formatMonth(ym: string): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", month: "long", year: "numeric" }).format(new Date(ym + "-15T12:00:00"));
}

function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
