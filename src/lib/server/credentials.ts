import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const AUTH_DIR = path.join(process.cwd(), "data", "_auth");
const CREDENTIALS_FILE = path.join(AUTH_DIR, "credentials.json");
const INVITES_FILE = path.join(AUTH_DIR, "invites.json");
const INVITE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

interface CredentialRecord {
  salt: string;
  hash: string;
}
type CredentialsMap = Record<string, CredentialRecord>;

interface InviteRecord {
  email: string;
  expiresAt: number;
  used: boolean;
}
type InvitesMap = Record<string, InviteRecord>;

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

// scrypt dipilih daripada bcrypt: built-in Node, tanpa native module,
// tidak berisiko gagal compile di VPS (pelajaran dari kasus `canvas` sebelumnya)
export function hashPassword(password: string): CredentialRecord {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPasswordHash(password: string, record: CredentialRecord): boolean {
  const attempt = scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, "hex");
  if (attempt.length !== stored.length) return false;
  return timingSafeEqual(attempt, stored);
}

export async function getCredential(email: string): Promise<CredentialRecord | null> {
  const creds = await readJson<CredentialsMap>(CREDENTIALS_FILE, {});
  return creds[email.toLowerCase()] ?? null;
}

export async function hasCredential(email: string): Promise<boolean> {
  return (await getCredential(email)) !== null;
}

export async function setCredential(email: string, record: CredentialRecord): Promise<void> {
  const creds = await readJson<CredentialsMap>(CREDENTIALS_FILE, {});
  creds[email.toLowerCase()] = record;
  await writeJsonAtomic(CREDENTIALS_FILE, creds);
}

export async function createInvite(email: string): Promise<string> {
  const invites = await readJson<InvitesMap>(INVITES_FILE, {});
  const token = randomBytes(24).toString("hex");
  invites[token] = { email: email.toLowerCase(), expiresAt: Date.now() + INVITE_TTL_MS, used: false };
  await writeJsonAtomic(INVITES_FILE, invites);
  return token;
}

export async function consumeInvite(token: string, email: string): Promise<boolean> {
  const invites = await readJson<InvitesMap>(INVITES_FILE, {});
  const invite = invites[token];
  if (!invite || invite.used) return false;
  if (invite.expiresAt < Date.now()) return false;
  if (invite.email !== email.toLowerCase()) return false;

  invite.used = true;
  await writeJsonAtomic(INVITES_FILE, invites);
  return true;
}
