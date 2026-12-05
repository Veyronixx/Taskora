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

export const GET: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);
  if (isRateLimited(`shortcut:${ip}`, 30, 60 * 1000)) {
    return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const token = request.headers.get("x-shortcut-token");
  const email = await resolveShortcutEmail(token);

  if (!email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDataDir();

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return Response.json({ error: "Invalid user" }, { status: 400 });
  }

  const stored =
    ((await readJsonFile(filePath)) as StoredPayload | null) ?? emptyStoredPayload();

  const slice = migrateDailyReset(storedToSlice(stored));

  const accounts = Object.fromEntries(
    slice.accounts.map((account) => [account.name, account.id])
  );

  return Response.json(accounts);
};
