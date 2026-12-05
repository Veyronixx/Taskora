import type { APIRoute } from "astro";
import { isEmailAllowed } from "@/lib/server/authEnv";
import { consumeInvite, hasCredential, hashPassword, setCredential } from "@/lib/server/credentials";
import { createShortcutToken } from "@/lib/server/shortcutTokens";
import { isRateLimited, getClientIp } from "@/lib/server/rateLimit";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);
  if (isRateLimited(`register:${ip}`, 10, 15 * 60 * 1000)) {
    return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }

  let body: { email?: unknown; token?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !token || !password) {
    return Response.json({ error: "Email, token, and password are required" }, { status: 400 });
  }
  if (password.length < 10) {
    return Response.json({ error: "Password must be at least 10 characters" }, { status: 400 });
  }
  if (!isEmailAllowed(email)) {
    return Response.json({ error: "Email is not allowed" }, { status: 403 });
  }
  if (await hasCredential(email)) {
    return Response.json({ error: "Password already set for this email. Use the login page instead." }, { status: 409 });
  }

  const validInvite = await consumeInvite(token, email);
  if (!validInvite) {
    return Response.json({ error: "Invite link is invalid, expired, or already used" }, { status: 400 });
  }

  await setCredential(email, hashPassword(password));

  // sekalian generate Shortcut token — user dapat keduanya dari 1 link invite
  const shortcutToken = await createShortcutToken(email);

  return Response.json({ ok: true, shortcutToken });
};
