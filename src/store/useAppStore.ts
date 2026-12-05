import { create } from "zustand";
import type {
  Account,
  ActivityLogEntry,
  Category,
  Plan,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
  Transaction,
} from "@/types";
import { calendarDateInTimeZone, computeStreak, todayString } from "@/lib/date";
import { diffTaskSnapshot, prependActivityLog } from "@/lib/activityLog";
import { notifyFinanceTransaction } from "@/lib/client/financeNotify";
import { recalculateAccountBalances } from "@/lib/finance/balances";
import { PRESET_CATEGORIES } from "@/lib/finance/defaults";
import { findDuplicateCategory } from "@/lib/finance/categoryName";
import {
  countEffectiveDone,
  defaultActivityLog,
  defaultNotifications,
  defaultProfile,
  emptyStoredPayload,
  normalizeActivityLog,
  normalizeNotifications,
  storedToSlice,
  syncCompletionHistory,
  type NotificationSettings,
  type StoredPayload,
  type UserProfile,
} from "@/lib/taskState";

function uid(): string {
  return crypto.randomUUID();
}

function notificationDayKey(s: { notifications: NotificationSettings }): string {
  const tz = s.notifications?.timezone?.trim() || "Asia/Jakarta";
  return calendarDateInTimeZone(tz);
}

export interface AppState {
  /** Set after successful /api/load or when no email (empty app). */
  initialized: boolean;
  /** Email used for API; null if none configured. */
  email: string | null;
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

interface AppActions {
  hydrateFromServer: (payload: StoredPayload, email: string) => void;
  updateProfile: (partial: Partial<UserProfile>) => void;
  updateNotifications: (partial: Partial<NotificationSettings>) => void;
  addProject: (name: string, description: string) => string;
  updateProject: (id: string, name: string, description: string) => void;
  deleteProject: (id: string) => void;
  addTask: (
    projectId: string,
    partial: {
      title: string;
      status?: TaskStatus;
      tag?: string;
      dueDate?: string;
      priority?: TaskPriority;
      reminderTime?: string;
    },
  ) => string;
  updateTask: (
    id: string,
    partial: Partial<
      Pick<
        Task,
        | "title"
        | "status"
        | "tag"
        | "dueDate"
        | "priority"
        | "completedAtDate"
        | "dailyCompletedPeriodKey"
        | "dueReminderSentForDueDate"
        | "reminderTime"
        | "taskReminderSentDate"
      >
    >,
  ) => void;
  deleteTask: (id: string) => void;
  toggleTaskDone: (id: string) => void;
  addTransaction: (partial: Omit<Transaction, "id">) => string;
  updateTransaction: (id: string, partial: Omit<Transaction, "id" | "transferId">) => void;
  /** Removes the entry; for a transfer, both legs. */
  deleteTransaction: (id: string) => void;
  /** Creates (or, with `transferId`, rewrites) the two legs of a move between own accounts. */
  saveTransfer: (t: { fromId: string; toId: string; amount: number; date: string; note?: string }, transferId?: string) => boolean;
  /** Bills, savings goals and debts; callers pass an immutable update. */
  updatePlan: (fn: (p: Plan) => Plan) => void;
  setCategoryBudget: (id: string, budget: number | undefined) => void;
  addCategory: (name: string, type: Category["type"]) => string;
  updateCategory: (id: string, name: string) => void;
  deleteCategory: (id: string) => void;
  addAccount: (name: string) => string;
  updateAccount: (id: string, name: string) => void;
  /** Removes the account and all transactions for that account. Returns false if the id was not found. */
  deleteAccount: (id: string) => boolean;
  /** Clear all transactions; balances recalculated per account. */
  clearTransactionsOnly: () => void;
  /** Clear accounts and transactions. */
  resetAccountsToDefault: () => void;
  /** Preset categories, no accounts, no transactions. */
  resetAllFinanceData: () => void;
  removeActivityLogEntries: (ids: string[]) => void;
  /** Clear all projects, tasks, and streak history. */
  resetAllTasks: () => void;
  getStats: () => {
    totalProjects: number;
    totalTasks: number;
    completedTasks: number;
    streak: number;
  };
}

type Store = AppState & AppActions;

const emptySlice = storedToSlice(emptyStoredPayload());

const emptyState = (): Omit<AppState, "initialized" | "email"> => ({
  projects: [],
  tasks: [],
  completionHistory: [],
  lastResetDate: emptySlice.lastResetDate,
  profile: defaultProfile(),
  notifications: defaultNotifications(),
  activityLog: defaultActivityLog(),
  transactions: emptySlice.transactions,
  categories: emptySlice.categories,
  accounts: emptySlice.accounts,
  plan: emptySlice.plan,
});

export const useAppStore = create<Store>()((set, get) => ({
  initialized: false,
  email: null,
  ...emptyState(),

  hydrateFromServer: (payload, email) => {
    const slice = storedToSlice(payload);
    set({
      initialized: true,
      email,
      projects: slice.projects,
      tasks: slice.tasks,
      completionHistory: slice.completionHistory,
      lastResetDate: slice.lastResetDate,
      profile: slice.profile,
      notifications: slice.notifications,
      activityLog: slice.activityLog,
      transactions: slice.transactions,
      categories: slice.categories,
      accounts: slice.accounts,
      plan: slice.plan,
    });
  },

  updateProfile: (partial) => {
    set((s) => ({
      profile: {
        ...s.profile,
        ...partial,
        ...(partial.displayName !== undefined ? { displayName: partial.displayName.trim() } : {}),
      },
    }));
  },

  updateNotifications: (partial) => {
    set((s) => ({
      notifications: normalizeNotifications({ ...s.notifications, ...partial }),
    }));
  },

  addProject: (name, description) => {
    const id = uid();
    set((s) => ({
      projects: [
        ...s.projects,
        { id, name, description: description.trim(), createdAt: Date.now() },
      ],
    }));
    return id;
  },

  updateProject: (id, name, description) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === id ? { ...p, name, description: description.trim() } : p,
      ),
    }));
  },

  deleteProject: (id) => {
    set((s) => {
      const tasks = s.tasks.filter((t) => t.projectId !== id);
      return {
        projects: s.projects.filter((p) => p.id !== id),
        tasks,
        completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
      };
    });
  },

  addTask: (projectId, partial) => {
    const id = uid();
    const title = partial.title.trim();
    if (!title) return id;
    set((s) => {
      const st = partial.status ?? "todo";
      const rt = partial.reminderTime?.trim();
      const next: Task = {
        id,
        projectId,
        title,
        status: st,
        tag: partial.tag?.trim() || undefined,
        dueDate: partial.dueDate || undefined,
        priority: partial.priority ?? "medium",
        createdAt: Date.now(),
        ...(rt ? { reminderTime: rt } : {}),
        ...(st === "done" ? { completedAtDate: todayString() } : {}),
      };
      const tasks = [...s.tasks, next];
      const activityLog = prependActivityLog(s.activityLog, {
        action: "task_created",
        taskId: id,
        title: next.title,
        projectId: next.projectId,
        summary: "Task created",
      });
      return {
        tasks,
        completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        activityLog,
      };
    });
    return id;
  },

  updateTask: (id, partial) => {
    set((s) => {
      const before = s.tasks.find((t) => t.id === id);
      if (!before) return {};
      const tasks = s.tasks.map((t) => {
        if (t.id !== id) return t;
        let next: Task = {
          ...t,
          ...partial,
          title: partial.title?.trim() ?? t.title,
        };
        if (partial.dueDate !== undefined && partial.dueDate !== t.dueDate) {
          next.dueReminderSentForDueDate = undefined;
        }
        if (partial.reminderTime !== undefined) {
          const pr = partial.reminderTime.trim();
          next.reminderTime = pr || undefined;
          if (pr !== (t.reminderTime ?? "")) {
            next.taskReminderSentDate = undefined;
          }
        }
        if (partial.status !== undefined) {
          if (partial.status === "done") {
            next.completedAtDate = partial.completedAtDate ?? todayString();
            next.dailyCompletedPeriodKey = undefined;
            next.dueReminderSentForDueDate = undefined;
          } else if (partial.status === "daily") {
            next.completedAtDate = undefined;
            if (partial.dailyCompletedPeriodKey !== undefined) {
              next.dailyCompletedPeriodKey = partial.dailyCompletedPeriodKey;
            }
          } else {
            next.completedAtDate = undefined;
            next.dailyCompletedPeriodKey = undefined;
            if (t.status === "done") {
              next.dueReminderSentForDueDate = undefined;
            }
          }
        }
        return next;
      });
      const after = tasks.find((t) => t.id === id);
      if (!after) {
        return {
          tasks,
          completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        };
      }
      const diff = diffTaskSnapshot(before, after, notificationDayKey(s));
      const activityLog = diff
        ? prependActivityLog(s.activityLog, {
            action: "task_updated",
            taskId: after.id,
            title: after.title,
            projectId: after.projectId,
            summary: diff,
          })
        : s.activityLog;
      return {
        tasks,
        completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        activityLog,
      };
    });
  },

  deleteTask: (id) => {
    set((s) => {
      const t = s.tasks.find((x) => x.id === id);
      if (!t) return {};
      const tasks = s.tasks.filter((x) => x.id !== id);
      const activityLog = prependActivityLog(s.activityLog, {
        action: "task_deleted",
        taskId: t.id,
        title: t.title,
        projectId: t.projectId,
        summary: "Task deleted",
      });
      return {
        tasks,
        completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        activityLog,
      };
    });
  },

  toggleTaskDone: (id) => {
    set((s) => {
      const before = s.tasks.find((x) => x.id === id);
      if (!before) return s;
      const tasks = s.tasks.map((x) => {
        if (x.id !== id) return x;
        if (x.status === "daily") {
          const tz = s.notifications?.timezone?.trim() || "Asia/Jakarta";
          const p = calendarDateInTimeZone(tz);
          const filled = x.dailyCompletedPeriodKey === p;
          return {
            ...x,
            dailyCompletedPeriodKey: filled ? undefined : p,
          };
        }
        if (x.status === "done") {
          return {
            ...x,
            status: "todo" as TaskStatus,
            completedAtDate: undefined,
            dueReminderSentForDueDate: undefined,
          };
        }
        return {
          ...x,
          status: "done" as TaskStatus,
          completedAtDate: todayString(),
          dueReminderSentForDueDate: undefined,
        };
      });
      const after = tasks.find((x) => x.id === id);
      if (!after) {
        return {
          ...s,
          tasks,
          completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        };
      }
      const diff = diffTaskSnapshot(before, after, notificationDayKey(s));
      const activityLog = diff
        ? prependActivityLog(s.activityLog, {
            action: "task_updated",
            taskId: after.id,
            title: after.title,
            projectId: after.projectId,
            summary: diff,
          })
        : s.activityLog;
      return {
        ...s,
        tasks,
        completionHistory: syncCompletionHistory(tasks, s.completionHistory, notificationDayKey(s)),
        activityLog,
      };
    });
  },

  addCategory: (name, type) => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n || findDuplicateCategory(get().categories, n, type)) return "";
    const id = uid();
    set((s) => ({ categories: [...s.categories, { id, name: n, type }] }));
    return id;
  },

  updateCategory: (id, name) => {
    const n = name.trim().replace(/\s+/g, " ");
    const cat = get().categories.find((c) => c.id === id);
    if (!n || !cat || findDuplicateCategory(get().categories, n, cat.type, id)) return;
    set((s) => ({
      categories: s.categories.map((c) => (c.id === id ? { ...c, name: n } : c)),
    }));
  },

  deleteCategory: (id) => {
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      transactions: s.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: undefined } : t)),
    }));
  },

  addAccount: (name) => {
    const n = name.trim();
    if (!n) return "";
    const id = uid();
    set((s) => ({ accounts: [...s.accounts, { id, name: n, balance: 0 }] }));
    return id;
  },

  updateAccount: (id, name) => {
    const n = name.trim();
    if (!n) return;
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === id ? { ...a, name: n } : a)),
    }));
  },

  deleteAccount: (id) => {
    let deleted = false;
    set((s) => {
      if (!s.accounts.some((a) => a.id === id)) return {};
      deleted = true;
      const gone = new Set(s.transactions.filter((t) => t.accountId === id && t.transferId).map((t) => t.transferId));
      // A transfer whose other side is deleted becomes a plain entry on the surviving account.
      const nextTx = s.transactions
        .filter((t) => t.accountId !== id)
        .map((t) => (t.transferId && gone.has(t.transferId) ? { ...t, transferId: undefined } : t));
      const nextAccounts = s.accounts.filter((a) => a.id !== id);
      return {
        transactions: nextTx,
        accounts: recalculateAccountBalances(nextAccounts, nextTx),
      };
    });
    return deleted;
  },

  addTransaction: (partial) => {
    const amount = Math.abs(partial.amount);
    if (!Number.isFinite(amount) || amount <= 0) return "";
    const title = partial.title.trim();
    if (!title) return "";
    const accountId = partial.accountId;
    if (!accountId || !get().accounts.some((a) => a.id === accountId)) return "";
    const id = uid();
    const tx: Transaction = {
      id,
      type: partial.type,
      amount,
      title,
      accountId,
      categoryId: partial.categoryId,
      note: partial.note?.trim() || undefined,
      date: partial.date,
    };
    set((s) => {
      const next = [tx, ...s.transactions].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.id.localeCompare(a.id);
      });
      return {
        transactions: next,
        accounts: recalculateAccountBalances(s.accounts, next),
      };
    });
    const email = get().email;
    void notifyFinanceTransaction({
      email,
      type: tx.type,
      amount: tx.amount,
      title: tx.title,
      accountId: tx.accountId,
      categoryId: tx.categoryId,
      note: tx.note,
      date: tx.date,
    });
    return id;
  },

  updateTransaction: (id, partial) => {
    const amount = Math.abs(partial.amount);
    const title = partial.title.trim();
    if (!Number.isFinite(amount) || amount <= 0 || !title) return;
    if (!get().accounts.some((a) => a.id === partial.accountId)) return;
    set((s) => {
      const next = s.transactions
        .map((t) =>
          t.id === id
            ? { ...t, ...partial, amount, title, note: partial.note?.trim() || undefined }
            : t,
        )
        .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
      return { transactions: next, accounts: recalculateAccountBalances(s.accounts, next) };
    });
  },

  saveTransfer: ({ fromId, toId, amount, date, note }, transferId) => {
    const accs = get().accounts;
    const from = accs.find((a) => a.id === fromId);
    const to = accs.find((a) => a.id === toId);
    const n = Math.abs(amount);
    if (!from || !to || fromId === toId || !Number.isFinite(n) || n <= 0) return false;
    const tid = transferId ?? uid();
    const base = { amount: n, date, note: note?.trim() || undefined, transferId: tid };
    const legs: Transaction[] = [
      { ...base, id: uid(), type: "expense", title: `Transfer ke ${to.name}`, accountId: fromId },
      { ...base, id: uid(), type: "income", title: `Transfer dari ${from.name}`, accountId: toId },
    ];
    set((s) => {
      const next = [...legs, ...s.transactions.filter((t) => t.transferId !== tid)].sort((a, b) =>
        a.date !== b.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id),
      );
      return { transactions: next, accounts: recalculateAccountBalances(s.accounts, next) };
    });
    return true;
  },

  updatePlan: (fn) => set((s) => ({ plan: fn(s.plan) })),

  setCategoryBudget: (id, budget) => {
    const b = budget && Number.isFinite(budget) && budget > 0 ? budget : undefined;
    set((s) => ({ categories: s.categories.map((c) => (c.id === id ? { ...c, budget: b } : c)) }));
  },

  deleteTransaction: (id) => {
    set((s) => {
      const t = s.transactions.find((x) => x.id === id);
      if (!t) return {};
      const next = s.transactions.filter((x) => x.id !== id && !(t.transferId && x.transferId === t.transferId));
      return {
        transactions: next,
        accounts: recalculateAccountBalances(s.accounts, next),
      };
    });
  },

  clearTransactionsOnly: () => {
    set((s) => ({
      transactions: [],
      accounts: recalculateAccountBalances(s.accounts, []),
    }));
  },

  resetAccountsToDefault: () => {
    set({
      transactions: [],
      accounts: [],
    });
  },

  resetAllFinanceData: () => {
    set({
      transactions: [],
      categories: PRESET_CATEGORIES.map((c) => ({ ...c })),
      accounts: [],
    });
  },

  removeActivityLogEntries: (ids) => {
    const setIds = new Set(ids);
    if (setIds.size === 0) return;
    set((s) => ({
      activityLog: s.activityLog.filter((e) => !setIds.has(e.id)),
    }));
  },

  resetAllTasks: () => {
    set({
      projects: [],
      tasks: [],
      completionHistory: [],
      lastResetDate: todayString(),
    });
  },

  getStats: () => {
    const s = get();
    const totalProjects = s.projects.length;
    const totalTasks = s.tasks.length;
    const tz = s.notifications?.timezone?.trim() || "Asia/Jakarta";
    const completedTasks = countEffectiveDone(s.tasks, calendarDateInTimeZone(tz));
    const streak = computeStreak(new Set(s.completionHistory));
    return {
      totalProjects,
      totalTasks,
      completedTasks,
      streak,
    };
  },
}));
