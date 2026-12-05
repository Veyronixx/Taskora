import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server/runtimeEnv";

/** Server-only auth: enabled when password, session secret, and allowlist are all set. */
export function isAuthEnabled(): boolean {
  return Boolean(
    serverEnv("TASKFLOW_PASSWORD")?.length &&
      serverEnv("SESSION_SECRET")?.length &&
      serverEnv("ALLOWED_EMAILS")?.length,
  );
}

export function getAllowedEmails(): string[] {
  const raw = serverEnv("ALLOWED_EMAILS") ?? "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string): boolean {
  const e = email.trim().toLowerCase();
  return getAllowedEmails().includes(e);
}

export function verifyPassword(password: string): boolean {
  const expected = serverEnv("TASKFLOW_PASSWORD");
  if (!expected) return false;
  const a = Buffer.from(password, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
