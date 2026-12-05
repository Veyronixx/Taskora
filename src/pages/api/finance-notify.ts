import type { APIRoute } from "astro";
import { readJsonFile } from "@/lib/server/atomicJson";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";
import { resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { requireApiSession } from "@/lib/server/requireApiSession";
import { sendDiscordFinanceNotification } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { formatFinanceNotificationBlock } from "@/lib/server/formatFinanceNotification";
import { normalizeNotifications, normalizeAccounts, normalizeCategories, type StoredPayload } from "@/lib/taskState";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: {
    email?: unknown;
    type?: unknown;
    amount?: unknown;
    title?: unknown;
    accountId?: unknown;
    categoryId?: unknown;
    note?: unknown;
    date?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const email = body.email;
  if (typeof email !== "string" || !sanitizeEmailForFilename(email)) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const denied = requireApiSession(request, email);
  if (denied) return denied;

  if (body.type !== "income" && body.type !== "expense") {
    return new Response(JSON.stringify({ error: "Invalid type" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return new Response(JSON.stringify({ error: "Invalid amount" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return new Response(JSON.stringify({ error: "Invalid title" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";
  if (!accountId) {
    return new Response(JSON.stringify({ error: "Invalid account" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const categoryId =
    typeof body.categoryId === "string" && body.categoryId.trim() ? body.categoryId.trim() : undefined;

  const noteRaw = typeof body.note === "string" ? body.note : "";
  const dateRaw = typeof body.date === "string" ? body.date.trim() : "";
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : new Date().toISOString().slice(0, 10);

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const raw = await readJsonFile(filePath);
  const data = raw as StoredPayload | null;
  const n = normalizeNotifications(data?.notifications);

  if (!n.enabled) {
    return new Response(JSON.stringify({ ok: true, skipped: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const accounts = normalizeAccounts(data?.accounts);
  const categories = normalizeCategories(data?.categories);
  const accountName = accounts.find((a) => a.id === accountId)?.name?.trim() || "—";
  const categoryLabel = categoryId
    ? categories.find((c) => c.id === categoryId)?.name?.trim() || "—"
    : "—";

  const income = body.type === "income";
  const typeLabel = income ? "Income" : "Expense";
  const block = formatFinanceNotificationBlock({
    typeLabel,
    accountName,
    amount: Math.abs(amount),
    title,
    categoryLabel,
    note: noteRaw,
    transactionDate: ymd,
  });

  let delivered = false;

  if (n.notifyTelegram) {
    const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
    if (chatId) {
      const ok = await sendTelegramMessage(chatId, block);
      delivered = delivered || ok;
    }
  }

  if (n.notifyDiscord) {
    const webhookUrl = (n.discordWebhookUrl || (n.type === "discord" ? n.target : "")).trim();
    if (webhookUrl) {
      const ok = await sendDiscordFinanceNotification({
        webhookUrl,
        mentionUserId: n.discordUserId?.trim(),
        income,
        message: block,
      });
      delivered = delivered || ok;
    }
  }

  return new Response(JSON.stringify({ ok: true, delivered }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
