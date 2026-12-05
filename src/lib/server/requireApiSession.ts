import { isAuthEnabled, isEmailAllowed } from "@/lib/server/authEnv";
import { getCookie, verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/server/session";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Require a valid session cookie for the given email.
 * Fails closed when auth is not configured. Returns a Response to return early, or null if OK.
 */
export function requireApiSession(request: Request, email: string | null): Response | null {
  if (!isAuthEnabled()) return json(503, { error: "Authentication is not configured" });

  if (!email || !sanitizeEmailForFilename(email)) {
    return json(401, { error: "Unauthorized" });
  }

  const normalized = email.trim().toLowerCase();
  if (!isEmailAllowed(normalized)) {
    return json(403, { error: "Forbidden" });
  }

  const raw = getCookie(request, SESSION_COOKIE_NAME);
  if (!raw) {
    return json(401, { error: "Unauthorized" });
  }

  const session = verifySessionToken(raw);
  if (!session || session.email !== normalized) {
    return json(401, { error: "Unauthorized" });
  }

  return null;
}
