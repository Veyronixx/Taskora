export type TaskStatus = "todo" | "in_progress" | "done" | "daily";

export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  projectId: string;
  title: string;
  /**
   * Workflow column. Use **`"daily"`** for tasks that reset each local day and are included in the 21:00 reminder.
   */
  status: TaskStatus;
  tag?: string;
  dueDate?: string; // YYYY-MM-DD
  /**
   * Server cron: set to the same value as `dueDate` after sending the
   * “one day before due” Telegram, so it only fires once per due date.
   */
  dueReminderSentForDueDate?: string;
  /**
   * Optional daily wall time (HH:mm) in the user’s notification timezone for a custom nudge.
   */
  reminderTime?: string;
  /** YYYY-MM-DD (user tz): last day a custom `reminderTime` notification was sent for this task. */
  taskReminderSentDate?: string;
  priority: TaskPriority;
  createdAt: number;
  /**
   * When status is `done`: calendar day (YYYY-MM-DD) this task was marked done,
   * for streak counting (not every subsequent day).
   */
  completedAtDate?: string;
  /**
   * When status is `daily`: local calendar day (YYYY-MM-DD) when the user
   * completed it for “today” (`dailyPeriodKey()`). Unchecks after local midnight.
   */
  dailyCompletedPeriodKey?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  type: "income" | "expense";
  /** Monthly spending limit in IDR (expense categories only). */
  budget?: number;
}

export interface Account {
  id: string;
  name: string;
  balance: number;
}

export interface Transaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  title: string;
  accountId: string;
  categoryId?: string;
  note?: string;
  /** YYYY-MM-DD */
  date: string;
  /**
   * Set on both legs of a move between the user's own accounts (expense on the source, income on the
   * destination). Legs stay plain income/expense so balances and the server keep working; the UI leaves
   * them out of income/spending totals.
   */
  transferId?: string;
  /** @deprecated use categoryId; kept for migration from older saves */
  category?: string;
}

export type BillCurrency = "IDR" | "USD" | "EUR";

/** Something paid every month (rent, subscription, installment). */
export interface Bill {
  id: string;
  name: string;
  /** In `currency`; USD/EUR may have cents. */
  amount: number;
  /** Missing means IDR (older saves). */
  currency?: BillCurrency;
  /** For USD/EUR bills: Rupiah actually charged the last time it was paid; used as the estimate. */
  lastIdr?: number;
  /** Day of month it is due, 1–31 (clamped to the month's length). */
  day: number;
  accountId?: string;
  categoryId?: string;
  /** YYYY-MM of the last month marked paid. */
  paidMonth?: string;
  /** Server cron: YYYY-MM-DD due date the "due tomorrow" Telegram was sent for. */
  remindedFor?: string;
}

/** Savings target; progress is an account's balance when linked, otherwise the manual amount. */
export interface Goal {
  id: string;
  name: string;
  target: number;
  accountId?: string;
  saved?: number;
  /** YYYY-MM-DD */
  deadline?: string;
}

export interface Debt {
  id: string;
  person: string;
  amount: number;
  /** owed_to_me: they borrowed from me (piutang). i_owe: I borrowed (utang). */
  direction: "owed_to_me" | "i_owe";
  note?: string;
  /** YYYY-MM-DD */
  date: string;
  settled?: boolean;
}

export interface Plan {
  bills: Bill[];
  goals: Goal[];
  debts: Debt[];
}

export type ActivityAction = "task_created" | "task_updated" | "task_deleted";

export interface ActivityLogEntry {
  id: string;
  /** Unix ms */
  at: number;
  action: ActivityAction;
  taskId: string;
  title: string;
  projectId: string;
  /** Short human-readable description of what changed */
  summary: string;
}
