import type { APIRoute } from "astro";
import { readJsonFile } from "@/lib/server/atomicJson";
import { ensureDataDir, resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { resolveShortcutEmail } from "@/lib/server/shortcutTokens";
import { isRateLimited, getClientIp } from "@/lib/server/rateLimit";
import {
  emptyStoredPayload,
  migrateDailyReset,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";

export const prerender = false;

// GET /api/shortcut/categories?type=income  atau  ?type=expense
export const GET: APIRoute = async ({ request, url }) => {
  const ip = getClientIp(request);
  if (isRateLimited(`shortcut:${ip}`, 30, 60 * 1000)) {
    return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const token = request.headers.get("x-shortcut-token");
  const email = await resolveShortcutEmail(token);

  if (!email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const type = url.searchParams.get("type");
  if (type !== "income" && type !== "expense") {
    return Response.json({ error: "type harus 'income' atau 'expense'" }, { status: 400 });
  }

  await ensureDataDir();

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return Response.json({ error: "Invalid user" }, { status: 400 });
  }

  const stored =
    ((await readJsonFile(filePath)) as StoredPayload | null) ?? emptyStoredPayload();
  const slice = migrateDailyReset(storedToSlice(stored));

  const names = slice.categories.filter((c) => c.type === type).map((c) => c.name);
  return Response.json(names);
};
