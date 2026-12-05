import { timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { serverEnv } from "@/lib/server/runtimeEnv";

const AUTH_DIR = path.join(process.cwd(), "data", "_auth");
const TOKENS_FILE = path.join(AUTH_DIR, "shortcut-tokens.json");

type TokensMap = Record<string, string>; // email -> token

async function readTokens(): Promise<TokensMap> {
  try {
    return JSON.parse(await fs.readFile(TOKENS_FILE, "utf8")) as TokensMap;
  } catch {
    return {};
  }
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Resolve header x-shortcut-token jadi email pemiliknya.
 * Cek token per-user dulu, kalau tidak ketemu fallback ke setup lama
 * (SHORTCUT_TOKEN + SHORTCUT_USER_EMAIL) supaya config existing tetap jalan.
 */
export async function resolveShortcutEmail(token: string | null): Promise<string | null> {
  if (!token) return null;

  const tokens = await readTokens();
  for (const [email, storedToken] of Object.entries(tokens)) {
    if (safeCompare(token, storedToken)) return email;
  }

  const legacyToken = serverEnv("SHORTCUT_TOKEN");
  const legacyEmail = serverEnv("SHORTCUT_USER_EMAIL");
  if (legacyToken && legacyEmail && safeCompare(token, legacyToken)) {
    return legacyEmail;
  }

  return null;
}
