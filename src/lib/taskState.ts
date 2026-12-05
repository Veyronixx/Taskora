import { recalculateAccountBalances } from "@/lib/finance/balances";
import { PRESET_CATEGORIES } from "@/lib/finance/defaults";
import type { Account, ActivityLogEntry, Bill, Category, Debt, Goal, Plan, Project, Task, TaskStatus, Transaction } from "@/types";
import { dailyPeriodKey, todayString } from "@/lib/date";
import {
  DEFAULT_DAILY_REMINDER_TIME,
  DEFAULT_DUE_REMINDER_TIME,
  normalizeReminderTimeInput,
  parseReminderTime,
} from "@/lib/reminderTime";

export type NotificationDeliveryType = "telegram" | "discord";

export interface NotificationSettings {
  enabled: boolean;
  /** Legacy single-channel hint; cron uses `notifyTelegram` and `notifyDiscord`. */
  type: NotificationDeliveryType;
  /** Send automated reminders to Telegram when set and chat ID is present. */
  notifyTelegram: boolean;
  /** Send automated reminders to Discord when set and webhook URL is present. */
  notifyDiscord: boolean;
  /** Telegram chat ID or Discord webhook URL (legacy `target` mirrors one of these). */
  target: string;
  telegramChatId?: string;
  /** Discord incoming webhook URL (channel Settings → Integrations → Webhooks). */
  discordWebhookUrl?: string;
  /** Discord user ID for @mentions in webhook messages. */
  discordUserId?: string;
  /** IANA zone used for the 21:00 reminder wall clock. */
  timezone: string;
  /** Local calendar date (in `timezone`) when we last sent the 9 PM incomplete-daily nudge. */
  lastReminderSentDate?: string;
  /** HH:mm (24h) in `timezone` — incomplete daily tasks reminder (default 21:00). */
  dailyReminderTime?: string;
  /** HH:mm (24h) in `timezone` — “due tomorrow” reminder (default 09:00). */
  dueReminderTime?: string;
}

export interface UserProfile {
  displayName: string;
}

export interface AppStateSlice {
  projects: Project[];
  tasks: Task[];
  completionHistory: string[];
  lastResetDate: string;
  profile: UserProfile;
  notifications: NotificationSettings;
  activityLog: ActivityLogEntry[];
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  plan: Plan;
}

export interface StoredPayload {
  projects: Project[];
  tasks: Task[];
  streak: {
    completionHistory: string[];
    lastResetDate: string;
  };
  lastUpdated: string;
  profile?: UserProfile;
  notifications?: NotificationSettings;
  activityLog?: ActivityLogEntry[];
  transactions?: Transaction[];
  categories?: Category[];
  accounts?: Account[];
  plan?: Plan;
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const pos = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const ymd = (v: unknown): string | undefined => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

function records(raw: unknown, max: number): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object" && typeof (e as { id?: unknown }).id === "string").slice(0, max);
}

export function normalizePlan(raw: unknown): Plan {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bills: Bill[] = [];
  for (const b of records(o.bills, 200)) {
    const name = str(b.name);
    const amount = pos(b.amount);
    const day = Math.round(Number(b.day));
    if (!name || !amount || !(day >= 1 && day <= 31)) continue;
    bills.push({
      id: b.id as string,
      name,
      amount,
      day,
      currency: b.currency === "USD" || b.currency === "EUR" ? b.currency : undefined,
      lastIdr: pos(b.lastIdr),
      accountId: str(b.accountId),
      categoryId: str(b.categoryId),
      paidMonth: typeof b.paidMonth === "string" && /^\d{4}-\d{2}$/.test(b.paidMonth) ? b.paidMonth : undefined,
      remindedFor: ymd(b.remindedFor),
    });
  }
  const goals: Goal[] = [];
  for (const g of records(o.goals, 100)) {
    const name = str(g.name);
    const target = pos(g.target);
    if (!name || !target) continue;
    goals.push({ id: g.id as string, name, target, accountId: str(g.accountId), saved: pos(g.saved), deadline: ymd(g.deadline) });
  }
  const debts: Debt[] = [];
  for (const d of records(o.debts, 500)) {
    const person = str(d.person);
    const amount = pos(d.amount);
    const date = ymd(d.date);
    if (!person || !amount || !date) continue;
    if (d.direction !== "owed_to_me" && d.direction !== "i_owe") continue;
    debts.push({ id: d.id as string, person, amount, direction: d.direction, note: str(d.note), date, settled: d.settled === true || undefined });
  }
  return { bills, goals, debts };
}

export function defaultProfile(): UserProfile {
  return { displayName: "" };
}

export function defaultNotifications(): NotificationSettings {
  return {
    enabled: false,
    type: "telegram",
    notifyTelegram: false,
    notifyDiscord: false,
    target: "",
    telegramChatId: "",
    discordWebhookUrl: "",
    discordUserId: "",
    timezone: "Asia/Jakarta",
    dailyReminderTime: DEFAULT_DAILY_REMINDER_TIME,
    dueReminderTime: DEFAULT_DUE_REMINDER_TIME,
  };
}

/** Accepts older JSON that may include `whatsapp` / `notifyWhatsapp` / `whatsappNumber` (ignored). */
export function normalizeNotifications(
  raw?: Partial<NotificationSettings> & {
    type?: NotificationDeliveryType | "whatsapp";
    notifyWhatsapp?: boolean;
    whatsappNumber?: string;
  },
): NotificationSettings {
  const d = defaultNotifications();
  const incoming = raw ? { ...raw } : {};
  delete (incoming as { notifyWhatsapp?: boolean }).notifyWhatsapp;
  delete (incoming as { whatsappNumber?: string }).whatsappNumber;

  const legacyType = raw?.type;
  const n = { ...d, ...incoming } as NotificationSettings & { type?: string };

  const legacyFlagsUnset =
    raw?.notifyTelegram === undefined &&
    raw?.notifyDiscord === undefined &&
    raw?.notifyWhatsapp === undefined;
  if (legacyFlagsUnset) {
    if (legacyType === "telegram") n.notifyTelegram = true;
    else if (legacyType === "discord") n.notifyDiscord = true;
  }

  if (!n.telegramChatId && legacyType === "telegram" && n.target) {
    n.telegramChatId = n.target;
  }
  if (!n.discordWebhookUrl && legacyType === "discord" && n.target?.startsWith("http")) {
    n.discordWebhookUrl = n.target;
  }
  if (!n.target) {
    if (legacyType === "telegram" && n.telegramChatId) n.target = n.telegramChatId;
    else if (legacyType === "discord" && n.discordWebhookUrl) n.target = n.discordWebhookUrl;
  }

  if (n.notifyTelegram && !n.notifyDiscord) n.type = "telegram";
  else if (!n.notifyTelegram && n.notifyDiscord) n.type = "discord";
  else n.type = "telegram";

  return {
    enabled: n.enabled,
    type: n.type as NotificationDeliveryType,
    notifyTelegram: n.notifyTelegram,
    notifyDiscord: n.notifyDiscord,
    target: n.target,
    telegramChatId: n.telegramChatId,
    discordWebhookUrl: n.discordWebhookUrl,
    discordUserId: n.discordUserId,
    timezone: n.timezone || d.timezone,
    lastReminderSentDate: n.lastReminderSentDate,
    dailyReminderTime: normalizeReminderTimeInput(n.dailyReminderTime, DEFAULT_DAILY_REMINDER_TIME),
    dueReminderTime: normalizeReminderTimeInput(n.dueReminderTime, DEFAULT_DUE_REMINDER_TIME),
  };
}

export function defaultActivityLog(): ActivityLogEntry[] {
  return [];
}

export function defaultTransactions(): Transaction[] {
  return [];
}

export function normalizeCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return [];
  const out: Category[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string") continue;
    if (o.type !== "income" && o.type !== "expense") continue;
    const name = o.name.trim();
    if (!name) continue;
    const budget = typeof o.budget === "number" && Number.isFinite(o.budget) && o.budget > 0 ? o.budget : undefined;
    out.push({ id: o.id, name, type: o.type, budget });
  }
  return out.slice(0, 500);
}

export function normalizeAccounts(raw: unknown): Account[] {
  if (!Array.isArray(raw)) return [];
  const out: Account[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string") continue;
    const rawB = typeof o.balance === "number" ? o.balance : Number(o.balance);
    const balance = Number.isFinite(rawB) ? rawB : 0;
    out.push({ id: o.id, name: o.name.trim(), balance });
  }
  return out.slice(0, 100);
}

export function normalizeTransactions(raw: unknown): Transaction[] {
  if (!Array.isArray(raw)) return [];
  const out: Transaction[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    if (typeof o.id !== "string") continue;
    if (o.type !== "income" && o.type !== "expense") continue;
    const rawAmount = typeof o.amount === "number" ? o.amount : Number(o.amount);
    const amount = Number.isFinite(rawAmount) ? Math.abs(rawAmount) : NaN;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (typeof o.title !== "string" || !o.title.trim()) continue;
    if (typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) continue;
    const accountId = typeof o.accountId === "string" ? o.accountId : "";
    const categoryId = typeof o.categoryId === "string" && o.categoryId.trim() ? o.categoryId.trim() : undefined;
    out.push({
      id: o.id,
      type: o.type,
      amount,
      title: o.title.trim(),
      accountId,
      categoryId,
      category: typeof o.category === "string" && o.category.trim() ? o.category.trim() : undefined,
      note: typeof o.note === "string" && o.note.trim() ? o.note.trim() : undefined,
      date: o.date,
      transferId: typeof o.transferId === "string" && o.transferId.trim() ? o.transferId.trim() : undefined,
    });
  }
  return out.slice(0, 20000);
}

export function normalizeActivityLog(raw: unknown): ActivityLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ActivityLogEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    if (
      typeof o.id !== "string" ||
      typeof o.at !== "number" ||
      typeof o.action !== "string" ||
      typeof o.taskId !== "string" ||
      typeof o.title !== "string" ||
      typeof o.projectId !== "string" ||
      typeof o.summary !== "string"
    ) {
      continue;
    }
    if (o.action !== "task_created" && o.action !== "task_updated" && o.action !== "task_deleted") {
      continue;
    }
    out.push({
      id: o.id,
      at: o.at,
      action: o.action,
      taskId: o.taskId,
      title: o.title,
      projectId: o.projectId,
      summary: o.summary,
    });
  }
  return out.slice(0, 200);
}

/** Canonical HH:mm so "9:00" and "09:00" match when merging cron vs client saves. */
function reminderTimeMergeKey(raw: string | undefined): string {
  const p = parseReminderTime(raw);
  if (!p) return "";
  return `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`;
}

/**
 * Preserve cron-written fields when the client omits them (JSON drops `undefined`).
 * If the user changes or clears `reminderTime`, do **not** keep `taskReminderSentDate` from disk
 * or the custom-task-reminders cron will skip as "already sent today" forever for that edit.
 */
function mergeTasksWithCronFields(existingTasks: Task[] | undefined, incomingTasks: Task[]): Task[] {
  const exMap = new Map((existingTasks || []).map((t) => [t.id, t]));
  return incomingTasks.map((t) => {
    const ex = exMap.get(t.id);
    if (!ex) return t;
    const sameReminder = reminderTimeMergeKey(t.reminderTime) === reminderTimeMergeKey(ex.reminderTime);
    return {
      ...t,
      taskReminderSentDate: sameReminder ? (t.taskReminderSentDate ?? ex.taskReminderSentDate) : t.taskReminderSentDate,
      dueReminderSentForDueDate: t.dueReminderSentForDueDate ?? ex.dueReminderSentForDueDate,
    };
  });
}

/** Merge server file with client save so cron-updated fields are not lost. */
/**
 * `deletedTransactionIds`: ids the saving tab loaded and then removed. When given, transactions on disk
 * that the tab never loaded (added by the Shortcut meanwhile) are kept instead of being overwritten.
 */
export function mergeStoredPayloadOnSave(
  existing: StoredPayload | null,
  incoming: StoredPayload,
  deletedTransactionIds?: string[],
): StoredPayload {
  if (!existing) {
    return {
      ...incoming,
      profile: { ...defaultProfile(), ...incoming.profile },
      notifications: normalizeNotifications(incoming.notifications),
      activityLog: normalizeActivityLog(incoming.activityLog),
      transactions: normalizeTransactions(incoming.transactions),
      categories: normalizeCategories(incoming.categories),
      accounts: normalizeAccounts(incoming.accounts),
      plan: normalizePlan(incoming.plan),
    };
  }
  // Keep the cron's `remindedFor` when the client copy predates it (same idea as mergeTasksWithCronFields).
  const exPlan = normalizePlan(existing.plan);
  const inPlan = incoming.plan !== undefined ? normalizePlan(incoming.plan) : exPlan;
  const exBills = new Map(exPlan.bills.map((b) => [b.id, b]));
  const plan: Plan = {
    ...inPlan,
    bills: inPlan.bills.map((b) => {
      const ex = exBills.get(b.id);
      return ex && !b.remindedFor && ex.day === b.day ? { ...b, remindedFor: ex.remindedFor } : b;
    }),
  };
  let transactions =
    incoming.transactions !== undefined
      ? normalizeTransactions(incoming.transactions)
      : normalizeTransactions(existing.transactions);
  let accounts =
    incoming.accounts !== undefined
      ? normalizeAccounts(incoming.accounts)
      : normalizeAccounts(existing.accounts);
  if (deletedTransactionIds && incoming.transactions !== undefined) {
    const seen = new Set([...transactions.map((t) => t.id), ...deletedTransactionIds]);
    const unseen = normalizeTransactions(existing.transactions).filter((t) => !seen.has(t.id));
    if (unseen.length) {
      transactions = [...unseen, ...transactions];
      accounts = recalculateAccountBalances(accounts, transactions);
    }
  }
  const exN = existing.notifications;
  const inN = incoming.notifications;
  const mergedNotifications = normalizeNotifications({
    ...exN,
    ...inN,
    lastReminderSentDate:
      inN?.lastReminderSentDate !== undefined ? inN.lastReminderSentDate : exN?.lastReminderSentDate,
  });
  return {
    ...incoming,
    tasks: mergeTasksWithCronFields(existing.tasks, incoming.tasks),
    profile: { ...defaultProfile(), ...existing.profile, ...incoming.profile },
    notifications: mergedNotifications,
    activityLog:
      incoming.activityLog !== undefined
        ? normalizeActivityLog(incoming.activityLog)
        : normalizeActivityLog(existing.activityLog),
    transactions,
    categories:
      incoming.categories !== undefined
        ? normalizeCategories(incoming.categories)
        : normalizeCategories(existing.categories),
    accounts,
    plan,
  };
}

/**
 * True if the task shows as checked off (done or daily done for “today”).
 * Pass `todayPeriodKey` from `calendarDateInTimeZone(notifications.timezone)` so Daily tasks match
 * Account → notification timezone; default is device-local `dailyPeriodKey()` for backwards compatibility.
 */
export function isTaskCheckedOff(task: Task, todayPeriodKey: string = dailyPeriodKey()): boolean {
  if (task.status === "done") return true;
  if (task.status === "daily") {
    return task.dailyCompletedPeriodKey === todayPeriodKey;
  }
  return false;
}

/** Daily tasks (`status === "daily"`) that are not completed for today (local). */
export function hasIncompleteDailyTasks(tasks: Task[]): boolean {
  return tasks.some((t) => t.status === "daily" && !isTaskCheckedOff(t));
}

/**
 * Like `isTaskCheckedOff` but for a specific calendar day (YYYY-MM-DD), e.g. the user’s
 * **notification** timezone date from `wallClockInTimeZone`. Server cron must use this — not
 * `dailyPeriodKey()` — or VPS UTC “today” will not match the user’s day.
 */
export function isTaskCheckedOffForCalendarDate(task: Task, calendarDateStr: string): boolean {
  if (task.status === "done") return true;
  if (task.status === "daily") {
    return task.dailyCompletedPeriodKey === calendarDateStr;
  }
  return false;
}

/** Daily tasks incomplete for `calendarDateStr` (user tz date string). */
export function hasIncompleteDailyTasksForCalendarDate(tasks: Task[], calendarDateStr: string): boolean {
  return tasks.some(
    (t) => t.status === "daily" && !isTaskCheckedOffForCalendarDate(t, calendarDateStr),
  );
}

export function syncCompletionHistory(
  tasks: Task[],
  history: string[],
  notificationDayKey: string = dailyPeriodKey(),
): string[] {
  const calToday = todayString();
  const period = notificationDayKey;
  const hasDaily = tasks.some((t) => t.status === "daily" && t.dailyCompletedPeriodKey === period);
  const hasDone = tasks.some((t) => t.status === "done" && t.completedAtDate === calToday);
  if (hasDaily || hasDone) {
    let next = history;
    if (hasDaily && !next.includes(period)) next = [...next, period];
    if (hasDone && !next.includes(calToday)) next = [...next, calToday];
    return next;
  }
  return history.filter((d) => d !== calToday && d !== period);
}

/** @deprecated Kept for JSON shape; no longer mutates tasks. */
export function migrateDailyReset(state: AppStateSlice): AppStateSlice {
  const today = todayString();
  return { ...state, lastResetDate: state.lastResetDate || today };
}

function findCategoryByLegacyName(
  categories: Category[],
  name: string,
  type: Transaction["type"],
): string | undefined {
  const n = name.trim().toLowerCase();
  const c = categories.find((x) => x.type === type && x.name.toLowerCase() === n);
  return c?.id;
}

/** Seed presets, map legacy category string, fix account ids, recalculate balances. No default account when empty. */
function ensureFinanceDefaults(slice: AppStateSlice): AppStateSlice {
  let categories = slice.categories.length > 0 ? [...slice.categories] : PRESET_CATEGORIES.map((c) => ({ ...c }));
  let accounts = slice.accounts.length > 0 ? [...slice.accounts] : [];

  const transactions = slice.transactions.map((t) => {
    let accountId = t.accountId;
    if (accounts.length > 0) {
      if (!accountId || !accounts.some((a) => a.id === accountId)) {
        accountId = accounts[0]!.id;
      }
    }
    let categoryId = t.categoryId;
    if (!categoryId && t.category) {
      const m = findCategoryByLegacyName(categories, t.category, t.type);
      if (m) categoryId = m;
    }
    const { category: _legacy, ...rest } = t;
    return {
      ...rest,
      accountId,
      categoryId,
    };
  });

  const balanced = recalculateAccountBalances(accounts, transactions);

  return {
    ...slice,
    categories,
    accounts: balanced,
    transactions,
  };
}

export function storedToSlice(s: StoredPayload): AppStateSlice {
  const base: AppStateSlice = {
    projects: s.projects,
    tasks: s.tasks,
    completionHistory: s.streak?.completionHistory ?? [],
    lastResetDate: s.streak?.lastResetDate || s.lastUpdated || todayString(),
    profile: { ...defaultProfile(), ...s.profile },
    notifications: normalizeNotifications(s.notifications),
    activityLog: normalizeActivityLog(s.activityLog),
    transactions: normalizeTransactions(s.transactions),
    categories: normalizeCategories(s.categories),
    accounts: normalizeAccounts(s.accounts),
    plan: normalizePlan(s.plan),
  };
  return ensureFinanceDefaults(base);
}

export function sliceToStored(s: AppStateSlice): StoredPayload {
  const n = normalizeNotifications(s.notifications);
  const normalizedTarget = n.telegramChatId?.trim() || n.discordWebhookUrl?.trim() || n.target;
  return {
    projects: s.projects,
    tasks: s.tasks,
    streak: {
      completionHistory: s.completionHistory,
      lastResetDate: s.lastResetDate,
    },
    lastUpdated: s.lastResetDate,
    profile: { ...defaultProfile(), ...s.profile },
    notifications: {
      ...n,
      target: normalizedTarget || n.target,
    },
    activityLog: s.activityLog,
    transactions: s.transactions,
    categories: s.categories,
    accounts: s.accounts,
    plan: s.plan,
  };
}

export function emptyStoredPayload(): StoredPayload {
  const t = todayString();
  const slice = migrateDailyReset({
    projects: [],
    tasks: [],
    completionHistory: [],
    lastResetDate: t,
    profile: defaultProfile(),
    notifications: defaultNotifications(),
    activityLog: defaultActivityLog(),
    transactions: defaultTransactions(),
    categories: [],
    accounts: [],
    plan: normalizePlan(undefined),
  });
  return sliceToStored(slice);
}

export function countEffectiveDone(
  tasks: { status: TaskStatus; dailyCompletedPeriodKey?: string }[],
  todayPeriodKey: string = dailyPeriodKey(),
): number {
  return tasks.filter(
    (t) =>
      t.status === "done" || (t.status === "daily" && t.dailyCompletedPeriodKey === todayPeriodKey),
  ).length;
}
