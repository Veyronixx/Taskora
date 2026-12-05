import type { Task } from "@/types";
import { previousCalendarDay } from "@/lib/date";
import { isTaskCheckedOff } from "@/lib/taskState";

/**
 * Tasks that should get a “due tomorrow” nudge today (`todayInTz` is YYYY-MM-DD in the user’s timezone).
 */
export function tasksNeedingDueReminder(tasks: Task[], todayInTz: string): Task[] {
  return tasks.filter((t) => {
    if (!t.dueDate) return false;
    if (isTaskCheckedOff(t, todayInTz)) return false;
    if (t.dueReminderSentForDueDate === t.dueDate) return false;
    return todayInTz === previousCalendarDay(t.dueDate);
  });
}

export function formatDueReminderMessage(tasks: Task[]): string {
  const lines = tasks.map((t) => `• ${t.title} (tenggat ${t.dueDate})`);
  return `⏰ Task yang jatuh tempo besok:\n${lines.join("\n")}`;
}
