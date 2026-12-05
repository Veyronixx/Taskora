import type { Task } from "@/types";

/** Brand purple `#8b5cf6` for embed accent. */
const EMBED_COLOR = 0x8b5cf6;

type DiscordEmbed = {
  title?: string;
  description: string;
  color: number;
  footer?: { text: string };
  timestamp?: string;
};

export async function postDiscordWebhook(
  webhookUrl: string,
  payload: {
    content?: string;
    embeds: DiscordEmbed[];
    allowed_mentions?: { users?: string[] };
  },
): Promise<boolean> {
  try {
    const body: Record<string, unknown> = { embeds: payload.embeds };
    if (payload.content) body.content = payload.content;
    if (payload.allowed_mentions?.users?.length) {
      body.allowed_mentions = { users: payload.allowed_mentions.users };
    }
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function mentionLine(userId: string | undefined): { content?: string; allowed?: { users: string[] } } {
  if (!userId?.trim()) return {};
  const id = userId.trim();
  return {
    content: `<@${id}>`,
    allowed: { users: [id] },
  };
}

export async function sendDiscordDailyTasksReminder(params: {
  webhookUrl: string;
  mentionUserId?: string;
  timezone: string;
}): Promise<boolean> {
  const { content, allowed } = mentionLine(params.mentionUserId);
  const desc = [
    "Daily tasks for today are still incomplete.",
    "",
    "Finish them before midnight in your local calendar day.",
    "",
    `**Timezone:** ${params.timezone}`,
  ].join("\n");

  return postDiscordWebhook(params.webhookUrl, {
    content,
    allowed_mentions: allowed,
    embeds: [
      {
        title: "Daily reminder",
        description: desc,
        color: EMBED_COLOR,
        footer: { text: "Taskflow" },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function sendDiscordTaskCustomReminder(params: {
  webhookUrl: string;
  mentionUserId?: string;
  title: string;
  description: string;
}): Promise<boolean> {
  const { content, allowed } = mentionLine(params.mentionUserId);
  const desc = params.description.slice(0, 3800);

  return postDiscordWebhook(params.webhookUrl, {
    content,
    allowed_mentions: allowed,
    embeds: [
      {
        title: params.title,
        description: desc,
        color: EMBED_COLOR,
        footer: { text: "Taskflow" },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function sendDiscordDueDateReminder(params: {
  webhookUrl: string;
  mentionUserId?: string;
  timezone: string;
  tasks: Task[];
}): Promise<boolean> {
  const { content, allowed } = mentionLine(params.mentionUserId);
  const lines = params.tasks.map((t) => `• ${t.title} — due ${t.dueDate}`);
  const body = lines.join("\n");
  const desc = [
    "These tasks are due **tomorrow** and are still open.",
    "",
    body.slice(0, 3800),
    "",
    `**Timezone:** ${params.timezone}`,
  ].join("\n");

  return postDiscordWebhook(params.webhookUrl, {
    content,
    allowed_mentions: allowed,
    embeds: [
      {
        title: "Due tomorrow",
        description: desc,
        color: EMBED_COLOR,
        footer: { text: "Taskflow" },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

const FINANCE_INCOME = 0x22c55e;
const FINANCE_EXPENSE = 0xef4444;

export async function sendDiscordFinanceNotification(params: {
  webhookUrl: string;
  mentionUserId?: string;
  income: boolean;
  /** Multiline block (Telegram-style layout). */
  message: string;
  /** Overrides the income/expense colour (e.g. a paid bill). */
  color?: number;
}): Promise<boolean> {
  const { content, allowed } = mentionLine(params.mentionUserId);

  return postDiscordWebhook(params.webhookUrl, {
    content,
    allowed_mentions: allowed,
    embeds: [
      {
        description: params.message.slice(0, 4000),
        color: params.color ?? (params.income ? FINANCE_INCOME : FINANCE_EXPENSE),
        footer: { text: "Taskflow · Finance" },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}
