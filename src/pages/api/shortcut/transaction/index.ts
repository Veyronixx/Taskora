import type { APIRoute } from "astro";
import { readJsonFile, updateJsonFile } from "@/lib/server/atomicJson";
import { ensureDataDir, resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { serverEnv } from "@/lib/server/runtimeEnv";
import { resolveShortcutEmail } from "@/lib/server/shortcutTokens";
import { isRateLimited, getClientIp } from "@/lib/server/rateLimit";
import { sendDiscordFinanceNotification } from "@/lib/server/discordWebhook";
import { sendTelegramMessage } from "@/lib/server/telegramNotify";
import { formatFinanceNotificationBlock } from "@/lib/server/formatFinanceNotification";
import {
  emptyStoredPayload,
  migrateDailyReset,
  normalizeNotifications,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";
import { recalculateAccountBalances } from "@/lib/finance/balances";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);
  if (isRateLimited(`shortcut:${ip}`, 30, 60 * 1000)) {
    return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const shortcutToken = request.headers.get("x-shortcut-token");
  const email = await resolveShortcutEmail(shortcutToken);

  if (!email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const auth = { email };

  let body: {
    type?: unknown;
    amount?: unknown;
    title?: unknown;
    note?: unknown;
    date?: unknown;
    accountId?: unknown;
    accountName?: unknown;
    categoryId?: unknown;
    categoryName?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.type !== "income" && body.type !== "expense") {
    return Response.json({ error: "Invalid type" }, { status: 400 });
  }

  const amount = Number(body.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json({ error: "Invalid amount" }, { status: 400 });
  }

  const filePath = resolveUserJsonPath(auth.email);

  if (!filePath) {
    return Response.json({ error: "Invalid user" }, { status: 400 });
  }

  await ensureDataDir();

  const stored =
    ((await readJsonFile(filePath)) as StoredPayload | null) ??
    emptyStoredPayload();

  const slice = migrateDailyReset(storedToSlice(stored));

  const accountName =
    typeof body.accountName === "string" ? body.accountName.trim() : "";

  const matchedAccount = accountName
    ? slice.accounts.find(
        (account) =>
          account.name.trim().toLowerCase() === accountName.toLowerCase(),
      )
    : undefined;

  let accountId = "";

  if (typeof body.accountId === "string" && body.accountId.trim()) {
    accountId = body.accountId.trim();
  } else if (accountName) {
    if (!matchedAccount) {
      return Response.json(
        {
          error: "Account not found",
          accountName,
          availableAccounts: slice.accounts.map((account) => account.name),
        },
        { status: 400 },
      );
    }

    accountId = matchedAccount.id;
  } else {
    accountId = slice.accounts[0]?.id || "";
  }

  const categoryName =
    typeof body.categoryName === "string" ? body.categoryName.trim() : "";

  const matchedCategory = categoryName
    ? slice.categories.find(
        (category) =>
          category.name.trim().toLowerCase() ===
            categoryName.toLowerCase() &&
          category.type === body.type,
      )
    : undefined;

  const categoryId =
    typeof body.categoryId === "string" && body.categoryId.trim()
      ? body.categoryId.trim()
      : matchedCategory?.id;

  if (categoryName && !matchedCategory) {
    return Response.json(
      {
        error: "Category not found",
        categoryName,
        type: body.type,
        availableCategories: slice.categories
          .filter((category) => category.type === body.type)
          .map((category) => category.name),
      },
      { status: 400 },
    );
  }

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : body.type === "income"
        ? "Pemasukan"
        : "Pengeluaran";

  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim()
      : undefined;

  const date =
    typeof body.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : new Date().toISOString().slice(0, 10);

  slice.transactions.unshift({
    id: crypto.randomUUID(),
    type: body.type,
    amount,
    title,
    accountId,
    categoryId,
    note,
    date,
  });

  slice.accounts = recalculateAccountBalances(
    slice.accounts,
    slice.transactions,
  );

  // Re-read inside the queue so a web save or cron that landed since the read above is not overwritten.
  const newTx = slice.transactions[0];
  await updateJsonFile(filePath, (current) => {
    const fresh = migrateDailyReset(storedToSlice(current ?? emptyStoredPayload()));
    fresh.transactions.unshift(newTx);
    fresh.accounts = recalculateAccountBalances(fresh.accounts, fresh.transactions);
    return sliceToStored(fresh);
  });

  const notifications = normalizeNotifications(stored.notifications);
  let delivered = false;

  if (notifications.enabled) {
    const accountLabel =
      slice.accounts.find((account) => account.id === accountId)?.name?.trim() ||
      "—";

    const categoryLabel = categoryId
      ? slice.categories
          .find((category) => category.id === categoryId)
          ?.name?.trim() || "—"
      : "—";

    const income = body.type === "income";

    const block = formatFinanceNotificationBlock({
      typeLabel: income ? "Income" : "Expense",
      accountName: accountLabel,
      amount: Math.abs(amount),
      title,
      categoryLabel,
      note: note ?? "",
      transactionDate: date,
    });

    if (notifications.notifyTelegram) {
      const chatId = (
        notifications.telegramChatId ||
        (notifications.type === "telegram" ? notifications.target : "")
      ).trim();

      if (chatId) {
        const ok = await sendTelegramMessage(chatId, block);
        delivered = delivered || ok;
      }
    }

    if (notifications.notifyDiscord) {
      const webhookUrl = (
        notifications.discordWebhookUrl ||
        (notifications.type === "discord" ? notifications.target : "")
      ).trim();

      if (webhookUrl) {
        const ok = await sendDiscordFinanceNotification({
          webhookUrl,
          mentionUserId: notifications.discordUserId?.trim(),
          income,
          message: block,
        });

        delivered = delivered || ok;
      }
    }
  }

  return Response.json({
    ok: true,
    delivered,
    account: matchedAccount?.name ?? accountName ?? null,
    accountId,
    category: matchedCategory?.name ?? categoryName ?? null,
    categoryId: categoryId ?? null,
  });
};
