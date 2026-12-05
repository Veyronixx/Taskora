import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server/runtimeEnv";

export const SESSION_COOKIE_NAME = "taskflow_session";

/** Default session length when “remember me” is off (matches previous behavior). */
export const SESSION_DEFAULT_MS = 7 * 24 * 60 * 60 * 1000;
/** Long session when user opts in to stay signed in. */
export const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;

export function getSessionSecret(): string {
  return serverEnv("SESSION_SECRET") ?? "";
}

export function createSessionToken(email: string, maxAgeMs: number): string {
  const secret = getSessionSecret();
  if (!secret) throw new Error("SESSION_SECRET missing");
  const exp = Date.now() + maxAgeMs;
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), exp })).toString(
    "base64url",
  );
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { email: string } | null {
  const secret = getSessionSecret();
  if (!secret || !token.includes(".")) return null;
  const dot = token.lastIndexOf(".");
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return null;
  const expectedSig = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      email?: string;
      exp?: number;
    };
    if (typeof data.email !== "string" || typeof data.exp !== "number") return null;
    if (Date.now() > data.exp) return null;
    return { email: data.email.toLowerCase() };
  } catch {
    return null;
  }
}

export function getCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const p = part.trim();
    const i = p.indexOf("=");
    if (i === -1) continue;
    const k = p.slice(0, i).trim();
    if (k === name) return decodeURIComponent(p.slice(i + 1));
  }
  return null;
}

export function buildSetCookieHeader(
  token: string,
  secure: boolean,
  maxAgeSec: number,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearCookieHeader(secure: boolean): string {
  const parts = [`${SESSION_COOKIE_NAME}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function isSecureRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.protocol === "https:") return true;
  const xf = request.headers.get("x-forwarded-proto");
  return xf === "https";
}
