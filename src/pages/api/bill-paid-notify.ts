import type { APIRoute } from "astro";
import { readJsonFile } from "@/lib/server/atomicJson";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";
import { resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { requireApiSession } from "@/lib/server/requireApiSession";
import { sendDiscordFinanceNotification } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { formatBillPaidBlock } from "@/lib/server/formatFinanceNotification";
import { getRates } from "@/lib/server/rates";
import { billDueDate, billIdr, formatBillAmount } from "@/lib/finance/plan";
import { normalizeNotifications, normalizePlan } from "@/lib/taskState";

export const prerender = false;

/** Report blue: a settled bill is neither income nor a new expense. */
const BILL_PAID_COLOR = 0x6f9bd8;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * "Bill paid" message to Telegram and/or Discord, sent when a bill is ticked on /plan.
 * The bill is read from the user's file (the tab saves before calling), and only a bill
 * already ticked for `month` is announced.
 */
export const POST: APIRoute = async ({ request }) => {
  let body: { email?: unknown; billId?: unknown; month?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const email = body.email;
  if (typeof email !== "string" || !sanitizeEmailForFilename(email)) return json({ error: "Invalid email" }, 400);
  const denied = requireApiSession(request, email);
  if (denied) return denied;

  const month = typeof body.month === "string" && /^\d{4}-\d{2}$/.test(body.month) ? body.month : "";
  if (typeof body.billId !== "string" || !month) return json({ error: "Invalid bill" }, 400);

  const filePath = resolveUserJsonPath(email);
  if (!filePath) return json({ error: "Invalid email" }, 400);
  const data = await readJsonFile(filePath);
  const n = normalizeNotifications(data?.notifications);
  if (!n.enabled) return json({ ok: true, skipped: true });

  const bill = normalizePlan(data?.plan).bills.find((b) => b.id === body.billId);
  if (!bill || bill.paidMonth !== month) return json({ ok: true, skipped: true });

  const foreign = Boolean(bill.currency && bill.currency !== "IDR");
  const rates = foreign ? await getRates() : null;
  const idr = foreign ? billIdr(bill, rates) : undefined;
  const [y, m] = month.split("-").map(Number);
  const nextMonth = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}`;
  const message = formatBillPaidBlock({
    name: bill.name,
    amount: formatBillAmount(bill.amount, bill.currency),
    inRupiah: idr ? `≈ ${formatBillAmount(idr)} (${rates ? "today's rate" : "last paid"})` : undefined,
    period: month,
    dueDate: billDueDate(bill, month),
    nextDue: billDueDate(bill, nextMonth),
  });

  let delivered = false;
  if (n.notifyTelegram) {
    const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
    if (chatId) delivered = (await sendTelegramMessage(chatId, message)) || delivered;
  }
  if (n.notifyDiscord) {
    const webhookUrl = (n.discordWebhookUrl || (n.type === "discord" ? n.target : "")).trim();
    if (webhookUrl) {
      delivered =
        (await sendDiscordFinanceNotification({
          webhookUrl,
          mentionUserId: n.discordUserId?.trim(),
          income: false,
          message,
          color: BILL_PAID_COLOR,
        })) || delivered;
    }
  }

  return json({ ok: true, delivered });
};
