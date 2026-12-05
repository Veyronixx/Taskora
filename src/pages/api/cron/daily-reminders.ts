import type { APIRoute } from "astro";
import { readJsonFile, updateJsonFile } from "@/lib/server/atomicJson";
import { verifyCronRequest } from "@/lib/server/cronAuth";
import { sendDiscordDailyTasksReminder } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { listUserDataJsonPaths } from "@/lib/server/userJsonFiles";
import { wallClockInTimeZone } from "@/lib/server/wallClock";
import {
  hasIncompleteDailyTasksForCalendarDate,
  migrateDailyReset,
  normalizeNotifications,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";
import { parseReminderTime, inReminderWindow } from "@/lib/reminderTime";

export const prerender = false;

const MESSAGE = "You have unfinished daily tasks. Complete them before midnight.";

/**
 * Call periodically (e.g. every 5 minutes) with `Authorization: Bearer <CRON_SECRET>`.
 * When it is the configured daily reminder time (default 21:00) in the user’s timezone and they have incomplete **Daily** tasks:
 * sends via Telegram and/or Discord per user flags (`notifyTelegram`, `notifyDiscord`).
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
    const t = parseReminderTime(n.dailyReminderTime);
    if (!t) {
      skipped++;
      continue;
    }
    const inWindow = inReminderWindow(hour, minute, t.h, t.m);
    if (!inWindow) {
      skipped++;
      continue;
    }
    if (n.lastReminderSentDate === dateStr) {
      skipped++;
      continue;
    }
    const rawTasks = Array.isArray(data.tasks) ? data.tasks : [];
    if (!hasIncompleteDailyTasksForCalendarDate(rawTasks, dateStr)) {
      skipped++;
      continue;
    }

    let delivered = false;

    if (n.notifyTelegram) {
      const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
      if (chatId) {
        const ok = await sendTelegramMessage(chatId, MESSAGE);
        delivered = delivered || ok;
      }
    }
    if (n.notifyDiscord) {
      const webhookUrl = (n.discordWebhookUrl || (n.type === "discord" ? n.target : "")).trim();
      if (webhookUrl) {
        const ok = await sendDiscordDailyTasksReminder({
          webhookUrl,
          mentionUserId: n.discordUserId?.trim(),
          timezone: tz,
        });
        delivered = delivered || ok;
      }
    }

    if (!delivered) {
      skipped++;
      continue;
    }

    await updateJsonFile(filePath, (current) => {
      if (!current) return null;
      const normalized = sliceToStored(migrateDailyReset(storedToSlice(current)));
      return {
        ...normalized,
        notifications: { ...normalizeNotifications(normalized.notifications), lastReminderSentDate: dateStr },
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
