import type { APIRoute } from "astro";
import { updateJsonFile } from "@/lib/server/atomicJson";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";
import { ensureDataDir, resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { requireApiSession } from "@/lib/server/requireApiSession";
import {
  mergeStoredPayloadOnSave,
  migrateDailyReset,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { email?: unknown; data?: unknown; deletedTransactionIds?: unknown };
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

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const denied = requireApiSession(request, email);
  if (denied) return denied;

  if (!body.data || typeof body.data !== "object") {
    return new Response(JSON.stringify({ error: "Invalid data" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  await ensureDataDir();
  const slice = migrateDailyReset(storedToSlice(body.data as StoredPayload));
  const incoming = sliceToStored(slice);
  const deleted = Array.isArray(body.deletedTransactionIds)
    ? body.deletedTransactionIds.filter((id): id is string => typeof id === "string")
    : undefined;
  const out = await updateJsonFile(filePath, (existing) => mergeStoredPayloadOnSave(existing, incoming, deleted));
  // The file holds transactions this tab has not loaded yet (from the Shortcut): ask it to refresh.
  const refresh = (out?.transactions?.length ?? 0) > (incoming.transactions?.length ?? 0);

  return new Response(JSON.stringify({ ok: true, refresh }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
