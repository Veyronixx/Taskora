import type { APIRoute } from "astro";
import { serverEnv } from "@/lib/server/runtimeEnv";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";

export const prerender = false;

interface TelegramUpdate {
  message?: {
    chat?: { id?: number };
    text?: string;
  };
}

export const POST: APIRoute = async ({ request }) => {
  // verifikasi request beneran dari Telegram, bukan orang iseng nembak endpoint ini
  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
  const expectedSecret = serverEnv("TELEGRAM_WEBHOOK_SECRET");

  if (!expectedSecret || secretHeader !== expectedSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = await request.json();
  } catch {
    return Response.json({ ok: true }); // Telegram tidak perlu tahu detail error kita
  }

  const chatId = update.message?.chat?.id;
  if (!chatId) {
    return Response.json({ ok: true });
  }

  const text =
    `Your Telegram Chat ID:\n\n` +
    `\`${chatId}\`\n\n` +
    `Copy this and paste it into Account Settings → Telegram on the TaskFlow dashboard.`;

  await sendTelegramMessage(String(chatId), text);

  return Response.json({ ok: true });
};
