import type { APIRoute } from "astro";
import { isAuthEnabled, isEmailAllowed, verifyPassword } from "@/lib/server/authEnv";
import { getCredential, verifyPasswordHash } from "@/lib/server/credentials";
import { isRateLimited, getClientIp } from "@/lib/server/rateLimit";
import {
  buildSetCookieHeader,
  createSessionToken,
  isSecureRequest,
  SESSION_DEFAULT_MS,
  SESSION_REMEMBER_MS,
} from "@/lib/server/session";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isAuthEnabled()) {
    return new Response(JSON.stringify({ error: "Authentication is not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  // rate limit: max 5 percobaan login per 15 menit per IP
  const ip = getClientIp(request);
  if (isRateLimited(`login:${ip}`, 5, 15 * 60 * 1000)) {
    return new Response(JSON.stringify({ error: "Too many attempts. Try again in 15 minutes." }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { email?: unknown; password?: unknown; rememberMe?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !sanitizeEmailForFilename(email) || !isEmailAllowed(email)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  // cek password per-user dulu; fallback ke shared password lama kalau
  // user ini belum pernah register lewat /register (masa transisi migrasi)
  const credential = await getCredential(email);
  const passwordOk = credential ? verifyPasswordHash(password, credential) : verifyPassword(password);

  if (!passwordOk) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rememberMe = body.rememberMe === true;
  const maxAgeMs = rememberMe ? SESSION_REMEMBER_MS : SESSION_DEFAULT_MS;
  const maxAgeSec = Math.floor(maxAgeMs / 1000);

  let token: string;
  try {
    token = createSessionToken(email, maxAgeMs);
  } catch {
    return new Response(JSON.stringify({ error: "Server misconfiguration" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const secure = isSecureRequest(request);

  return new Response(JSON.stringify({ ok: true, rememberMe }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": buildSetCookieHeader(token, secure, maxAgeSec),
    },
  });
};
