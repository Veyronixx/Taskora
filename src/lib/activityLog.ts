import { dailyPeriodKey } from "@/lib/date";
import type { ActivityLogEntry, Task, TaskPriority, TaskStatus } from "@/types";

export const MAX_ACTIVITY_LOG = 150;

const statusLabel: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "Dikerjakan",
  done: "Selesai",
  daily: "Harian",
};

const priorityLabel: Record<TaskPriority, string> = {
  low: "Rendah",
  medium: "Sedang",
  high: "Tinggi",
};

function fmtDate(v: string | undefined): string {
  return v === undefined || v === "" ? "—" : v;
}

/** Returns a short summary line if `before` and `after` differ; otherwise `null`. */
export function diffTaskSnapshot(
  before: Task,
  after: Task,
  todayPeriodKey: string = dailyPeriodKey(),
): string | null {
  const parts: string[] = [];
  if (before.title !== after.title) {
    parts.push(`judul: "${before.title}" → "${after.title}"`);
  }
  if (before.status !== after.status) {
    parts.push(`status: ${statusLabel[before.status]} → ${statusLabel[after.status]}`);
  }
  if (before.tag !== after.tag) {
    parts.push(`tag: ${fmtDate(before.tag)} → ${fmtDate(after.tag)}`);
  }
  if (before.dueDate !== after.dueDate) {
    parts.push(`tenggat: ${fmtDate(before.dueDate)} → ${fmtDate(after.dueDate)}`);
  }
  if (before.priority !== after.priority) {
    parts.push(`prioritas: ${priorityLabel[before.priority]} → ${priorityLabel[after.priority]}`);
  }
  if ((before.reminderTime ?? "") !== (after.reminderTime ?? "")) {
    parts.push(`pengingat: ${fmtDate(before.reminderTime)} → ${fmtDate(after.reminderTime)}`);
  }
  if (before.status === "daily" && after.status === "daily") {
    const p = todayPeriodKey;
    const bDone = before.dailyCompletedPeriodKey === p;
    const aDone = after.dailyCompletedPeriodKey === p;
    if (bDone !== aDone) {
      parts.push(aDone ? "harian: selesai hari ini" : "harian: dibatalkan hari ini");
    }
  }
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

export function newActivityEntry(
  partial: Omit<ActivityLogEntry, "id" | "at"> & { id?: string; at?: number },
): ActivityLogEntry {
  return {
    id: partial.id ?? crypto.randomUUID(),
    at: partial.at ?? Date.now(),
    action: partial.action,
    taskId: partial.taskId,
    title: partial.title,
    projectId: partial.projectId,
    summary: partial.summary,
  };
}

export function prependActivityLog(
  prev: ActivityLogEntry[],
  entry: Omit<ActivityLogEntry, "id" | "at">,
): ActivityLogEntry[] {
  return [newActivityEntry(entry), ...prev].slice(0, MAX_ACTIVITY_LOG);
}
