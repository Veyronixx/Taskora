import type { APIRoute } from "astro";
import { isEmailAllowed, verifyPassword } from "@/lib/server/authEnv";
import { createSessionToken } from "@/lib/server/session";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { email?: unknown; password?: unknown };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !sanitizeEmailForFilename(email) || !isEmailAllowed(email)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!verifyPassword(password)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = createSessionToken(email, 365 * 24 * 60 * 60 * 1000);

  return Response.json({ token });
};