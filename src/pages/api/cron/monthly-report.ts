import type { APIRoute } from "astro";
import { readJsonFile } from "@/lib/server/atomicJson";
import { verifyCronRequest } from "@/lib/server/cronAuth";
import { listUserDataJsonPaths } from "@/lib/server/userJsonFiles";
import { sendTelegramDocument, sendDocumentToBackupBot } from "@/lib/server/telegramNotify";
import {
  normalizeAccounts,
  normalizeCategories,
  normalizeNotifications,
  normalizePlan,
  normalizeTransactions,
  type StoredPayload,
} from "@/lib/taskState";
import { getRates } from "@/lib/server/rates";
import { buildMonthlyReportBuffer, monthlyReportFilename, monthlySummaryText } from "@/lib/server/monthlyReport";

export const prerender = false;

function previousMonth(): { year: number; month: number } {
  const now = new Date();
  const m = now.getMonth(); // 0-indexed; bulan lalu = m (1-indexed) - 1... lihat di bawah
  if (m === 0) return { year: now.getFullYear() - 1, month: 12 };
  return { year: now.getFullYear(), month: m };
}

export const POST: APIRoute = async ({ request }) => {
  if (!verifyCronRequest(request)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const { year, month } = previousMonth();
  const paths = await listUserDataJsonPaths();
  let sent = 0;
  let skipped = 0;

  for (const filePath of paths) {
    const data = (await readJsonFile(filePath)) as StoredPayload | null;
    if (!data) { skipped++; continue; }

    const n = normalizeNotifications(data.notifications);
    if (!n.enabled || !n.notifyTelegram) { skipped++; continue; }

    const chatId = (n.telegramChatId || (n.type === "telegram" ? n.target : "")).trim();
    if (!chatId) { skipped++; continue; }

    const reportInput = {
      year,
      month,
      transactions: normalizeTransactions(data.transactions),
      categories: normalizeCategories(data.categories),
      accounts: normalizeAccounts(data.accounts),
      plan: normalizePlan(data.plan),
      rates: await getRates(),
    };
    const buffer = await buildMonthlyReportBuffer(reportInput);
    const caption = monthlySummaryText(reportInput);

    // kirim juga ke bot backup khusus, terpisah dari notifikasi per-user
    await sendDocumentToBackupBot(
      buffer,
      monthlyReportFilename(year, month),
      caption,
    );

    const ok = await sendTelegramDocument(
      chatId,
      buffer,
      monthlyReportFilename(year, month),
      caption,
    );
    ok ? sent++ : skipped++;
  }

  return new Response(JSON.stringify({ ok: true, sent, skipped, files: paths.length }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

export const GET: APIRoute = async (ctx) => POST(ctx);