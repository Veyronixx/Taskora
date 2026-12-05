import type { APIRoute } from "astro";
import { updateJsonFile } from "@/lib/server/atomicJson";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";
import { ensureDataDir, resolveUserJsonPath } from "@/lib/server/userDataPaths";
import { requireApiSession } from "@/lib/server/requireApiSession";
import {
  emptyStoredPayload,
  migrateDailyReset,
  sliceToStored,
  storedToSlice,
  type StoredPayload,
} from "@/lib/taskState";

export const prerender = false;

export const GET: APIRoute = async ({ url, request }) => {
  const email = url.searchParams.get("email");
  if (!email || !sanitizeEmailForFilename(email)) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const denied = requireApiSession(request, email);
  if (denied) return denied;

  const filePath = resolveUserJsonPath(email);
  if (!filePath) {
    return new Response(JSON.stringify({ error: "Invalid email" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  await ensureDataDir();

  let out: StoredPayload = emptyStoredPayload();
  await updateJsonFile(filePath, (current) => {
    const data = current ?? emptyStoredPayload();
    out = sliceToStored(migrateDailyReset(storedToSlice(data)));
    return !current || JSON.stringify(data) !== JSON.stringify(out) ? out : null;
  });

  return new Response(JSON.stringify(out), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
