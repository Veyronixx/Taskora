import type { APIRoute } from "astro";
import { readJsonFile, updateJsonFile } from "@/lib/server/atomicJson";
import { verifyCronRequest } from "@/lib/server/cronAuth";
import { sendDiscordTaskCustomReminder } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { listUserDataJsonPaths } from "@/lib/server/userJsonFiles";
import { wallClockInTimeZone } from "@/lib/server/wallClock";
import { parseReminderTime, inReminderWindow } from "@/lib/reminderTime";
import {
  isTaskCheckedOffForCalendarDate,
  migrateDailyReset,
  normalizeNotifications,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";
import type { Task } from "@/types";

export const prerender = false;

function formatGroupMessage(tasks: Task[], timeLabel: string): string {
  const lines = tasks.map((t) => `• ${t.title}`);
  return `Task reminder (${timeLabel})\n${lines.join("\n")}`;
}

/**
 * Per-task `reminderTime` (HH:mm) in the user’s notification timezone.
 * Call periodically (e.g. every 5 minutes) with `Authorization: Bearer <CRON_SECRET>`.
 */
export const POST: APIRoute = async ({ request }) => {
  if (!verifyCronRequest(request)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const paths = await listUserDataJsonPaths();
  let sent = 0;
  let skipped = 0;

  for (const filePath of paths) {
    const data = await readJsonFile(filePath);
    if (!data) {
      skipped++;
      continue;
    }
    const n = normalizeNotifications(data.notifications);
    if (!n.enabled) {
      skipped++;
      continue;
    }

    const tz = n.timezone || "Asia/Jakarta";
    const { dateStr, hour, minute } = wallClockInTimeZone(tz);
    const rawTasks = Array.isArray(data.tasks) ? data.tasks : [];

    const due: Task[] = [];
    for (const t of rawTasks) {
      if (!t.reminderTime?.trim()) continue;
      const parsed = parseReminderTime(t.reminderTime);
      if (!parsed) continue;
      if (!inReminderWindow(hour, minute, parsed.h, parsed.m)) continue;
      if (isTaskCheckedOffForCalendarDate(t, dateStr)) continue;
      if (t.taskReminderSentDate === dateStr) continue;
      due.push(t);
    }

    if (due.length === 0) {
      skipped++;
      continue;
    }

    const byTime = new Map<string, Task[]>();
    for (const t of due) {
      const k = t.reminderTime!.trim();
      if (!byTime.has(k)) byTime.set(k, []);
      byTime.get(k)!.push(t);
    }

    let deliveredAny = false;
    for (const [timeLabel, group] of byTime) {
      const message = formatGroupMessage(group, timeLabel);

      if (n.notifyTelegram) {
        const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
        if (chatId) {
          const ok = await sendTelegramMessage(chatId, message);
          deliveredAny = deliveredAny || ok;
        }
      }
      if (n.notifyDiscord) {
        const webhookUrl = (n.discordWebhookUrl || (n.type === "discord" ? n.target : "")).trim();
        if (webhookUrl) {
          const ok = await sendDiscordTaskCustomReminder({
            webhookUrl,
            mentionUserId: n.discordUserId?.trim(),
            title: `Task reminder (${timeLabel})`,
            description: group.map((t) => `• ${t.title}`).join("\n"),
          });
          deliveredAny = deliveredAny || ok;
        }
      }
    }

    if (!deliveredAny) {
      skipped++;
      continue;
    }

    const pendingIds = new Set(due.map((t) => t.id));
    await updateJsonFile(filePath, (current) => {
      if (!current) return null;
      const normalized = sliceToStored(migrateDailyReset(storedToSlice(current)));
      return {
        ...normalized,
        tasks: (normalized.tasks ?? []).map((t) => (pendingIds.has(t.id) ? { ...t, taskReminderSentDate: dateStr } : t)),
      };
    });
    sent++;
  }

  return new Response(JSON.stringify({ ok: true, sent, skipped, files: paths.length }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

export const GET: APIRoute = async (ctx) => POST(ctx);
