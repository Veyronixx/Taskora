import { serverEnv } from "@/lib/server/runtimeEnv";

export async function sendTelegramMessage(chatId: string, text: string): Promise<boolean> {
  const token = serverEnv("TELEGRAM_BOT_TOKEN");
  if (!token || !chatId.trim()) return false;
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendTelegramDocument(
  chatId: string,
  buffer: Buffer,
  filename: string,
  caption?: string,
): Promise<boolean> {
  const token = serverEnv("TELEGRAM_BOT_TOKEN");
  if (!token || !chatId.trim()) return false;
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendDocument`;
  try {
    const form = new FormData();
    form.append("chat_id", chatId.trim());
    if (caption) form.append("caption", caption);
    form.append(
      "document",
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      filename,
    );
    const res = await fetch(url, { method: "POST", body: form });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendDocumentToBackupBot(
  buffer: Buffer,
  filename: string,
  caption?: string,
): Promise<boolean> {
  const token = serverEnv("BACKUP_BOT_TOKEN");
  const chatId = serverEnv("BACKUP_CHAT_ID");
  if (!token || !chatId) return false;
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendDocument`;
  try {
    const form = new FormData();
    form.append("chat_id", chatId.trim());
    if (caption) form.append("caption", caption);
    form.append(
      "document",
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      filename,
    );
    const res = await fetch(url, { method: "POST", body: form });
    return res.ok;
  } catch {
    return false;
  }
}