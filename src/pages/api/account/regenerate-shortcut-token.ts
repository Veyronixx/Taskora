import type { APIRoute } from "astro";
import { isAuthEnabled } from "@/lib/server/authEnv";
import { getCookie, verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/server/session";
import { createShortcutToken } from "@/lib/server/shortcutTokens";
import { isRateLimited, getClientIp } from "@/lib/server/rateLimit";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isAuthEnabled()) {
    return Response.json({ error: "Authentication is not configured" }, { status: 503 });
  }

  const ip = getClientIp(request);
  if (isRateLimited(`regen-shortcut:${ip}`, 5, 15 * 60 * 1000)) {
    return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  const raw = getCookie(request, SESSION_COOKIE_NAME);
  const session = raw ? verifySessionToken(raw) : null;
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await createShortcutToken(session.email);
  return Response.json({ ok: true, shortcutToken: token });
};
