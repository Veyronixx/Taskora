import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server/runtimeEnv";

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

/** Authorize scheduled job calls via `Authorization: Bearer <CRON_SECRET>` or `?secret=`. */
export function verifyCronRequest(request: Request): boolean {
  const secret = serverEnv("CRON_SECRET");
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  const bearer = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  let q = "";
  try {
    q = new URL(request.url).searchParams.get("secret") ?? "";
  } catch {
    /* ignore */
  }
  return safeEqual(bearer, secret) || safeEqual(q, secret);
}
