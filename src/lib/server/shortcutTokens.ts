import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { serverEnv } from "@/lib/server/runtimeEnv";

const AUTH_DIR = path.join(process.cwd(), "data", "_auth");
const TOKENS_FILE = path.join(AUTH_DIR, "shortcut-tokens.json");

interface TokenRecord {
  email: string;
  createdAt: number;
}
type TokensMap = Record<string, TokenRecord>; // key = token

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic<T>(filePath: string, data: T): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.tmp-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

async function resolveEmailByShortcutToken(token: string): Promise<string | null> {
  const tokens = await readJson<TokensMap>(TOKENS_FILE, {});
  return tokens[token]?.email ?? null;
}

/** Generate token baru untuk 1 email. Token lama milik email itu otomatis di-revoke (1 token aktif per email). */
export async function createShortcutToken(email: string): Promise<string> {
  const tokens = await readJson<TokensMap>(TOKENS_FILE, {});

  for (const [existingToken, record] of Object.entries(tokens)) {
    if (record.email.toLowerCase() === email.toLowerCase()) {
      delete tokens[existingToken];
    }
  }

  const token = randomBytes(32).toString("hex");
  tokens[token] = { email: email.toLowerCase(), createdAt: Date.now() };
  await writeJsonAtomic(TOKENS_FILE, tokens);
  return token;
}

export async function revokeShortcutToken(email: string): Promise<boolean> {
  const tokens = await readJson<TokensMap>(TOKENS_FILE, {});
  let revoked = false;
  for (const [token, record] of Object.entries(tokens)) {
    if (record.email.toLowerCase() === email.toLowerCase()) {
      delete tokens[token];
      revoked = true;
    }
  }
  if (revoked) await writeJsonAtomic(TOKENS_FILE, tokens);
  return revoked;
}

/**
 * Resolve email pemilik token. Cek token per-user dulu, fallback ke
 * SHORTCUT_TOKEN + SHORTCUT_USER_EMAIL statis (masa transisi).
 * Hapus fallback ini dari kode setelah semua device migrasi ke token per-user.
 */
export async function resolveShortcutEmail(token: string | null): Promise<string | null> {
  if (!token) return null;

  const perUserEmail = await resolveEmailByShortcutToken(token);
  if (perUserEmail) return perUserEmail;

  const legacyToken = serverEnv("SHORTCUT_TOKEN");
  const legacyEmail = serverEnv("SHORTCUT_USER_EMAIL");
  if (legacyToken && legacyEmail && token === legacyToken) {
    return legacyEmail;
  }

  return null;
}
