import type { APIRoute } from "astro";
import { readJsonFile, updateJsonFile } from "@/lib/server/atomicJson";
import { verifyCronRequest } from "@/lib/server/cronAuth";
import { sendDiscordDueDateReminder } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { listUserDataJsonPaths } from "@/lib/server/userJsonFiles";
import { wallClockInTimeZone } from "@/lib/server/wallClock";
import { formatDueReminderMessage, tasksNeedingDueReminder } from "@/lib/dueReminderLogic";
import {
  migrateDailyReset,
  normalizeNotifications,
  normalizePlan,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";
import type { Task } from "@/types";
import { addDays, billIdr, billsDueTomorrow, formatBillAmount } from "@/lib/finance/plan";
import { getRates } from "@/lib/server/rates";
import { parseReminderTime, inReminderWindow } from "@/lib/reminderTime";

export const prerender = false;

/**
 * Call periodically with `Authorization: Bearer <CRON_SECRET>`.
 * At the configured due-reminder time (default 09:00) local: Telegram and/or Discord when the matching notify flag is on.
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
    const t = parseReminderTime(n.dueReminderTime);
    if (!t) {
      skipped++;
      continue;
    }
    const inWindow = inReminderWindow(hour, minute, t.h, t.m);
    if (!inWindow) {
      skipped++;
      continue;
    }

    const rawTasks = Array.isArray(data.tasks) ? data.tasks : [];
    const pending = tasksNeedingDueReminder(rawTasks, dateStr);
    const plan = normalizePlan(data.plan);
    const bills = billsDueTomorrow(plan.bills, dateStr);
    if (pending.length === 0 && bills.length === 0) {
      skipped++;
      continue;
    }

    const rates = bills.some((b) => b.bill.currency && b.bill.currency !== "IDR") ? await getRates() : null;
    const billBlock = bills.length
      ? `💳 Tagihan jatuh tempo besok:\n${bills.map(({ bill }) => `• ${bill.name} — ${formatBillAmount(bill.amount, bill.currency)}${bill.currency && bill.currency !== "IDR" && billIdr(bill, rates) ? ` (≈ ${formatBillAmount(billIdr(bill, rates)!)})` : ""}`).join("\n")}`
      : "";
    const message = [pending.length ? formatDueReminderMessage(pending) : "", billBlock].filter(Boolean).join("\n\n");
    let delivered = false;
    let billsDelivered = false;

    if (n.notifyTelegram) {
      const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
      if (chatId) {
        const ok = await sendTelegramMessage(chatId, message);
        delivered = delivered || ok;
        billsDelivered = ok;
      }
    }
    // Bill reminders go to Telegram only; the Discord embed below is task-specific.
    if (n.notifyDiscord && pending.length > 0) {
      const webhookUrl = (n.discordWebhookUrl || (n.type === "discord" ? n.target : "")).trim();
      if (webhookUrl) {
        const ok = await sendDiscordDueDateReminder({
          webhookUrl,
          mentionUserId: n.discordUserId?.trim(),
          timezone: tz,
          tasks: pending,
        });
        delivered = delivered || ok;
      }
    }

    if (!delivered) {
      skipped++;
      continue;
    }

    const pendingIds = new Set(pending.map((t) => t.id));

    const remindedIds = new Set(billsDelivered ? bills.map(({ bill }) => bill.id) : []);
    await updateJsonFile(filePath, (current) => {
      if (!current) return null;
      const normalized = sliceToStored(migrateDailyReset(storedToSlice(current)));
      const freshPlan = normalizePlan(normalized.plan);
      return {
        ...normalized,
        tasks: (normalized.tasks ?? []).map((t) =>
          pendingIds.has(t.id) && t.dueDate ? { ...t, dueReminderSentForDueDate: t.dueDate } : t,
        ),
        plan: {
          ...freshPlan,
          bills: freshPlan.bills.map((b) => (remindedIds.has(b.id) ? { ...b, remindedFor: addDays(dateStr, 1) } : b)),
        },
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
