import fs from "node:fs/promises";
import path from "node:path";
import { sanitizeEmailForFilename } from "@/lib/server/emailFilename";

/** Absolute path to project `data` directory (created on demand). */
export function getDataDir(): string {
  return path.resolve(process.cwd(), "data");
}

export async function ensureDataDir(): Promise<string> {
  const dir = getDataDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/**
 * Resolve safe JSON path for an email. Returns null if email is invalid.
 */
export function resolveUserJsonPath(email: string): string | null {
  const safe = sanitizeEmailForFilename(email);
  if (!safe) return null;
  const dataDir = getDataDir();
  const resolved = path.resolve(dataDir, `${safe}.json`);
  const normalizedData = path.resolve(dataDir) + path.sep;
  if (!resolved.startsWith(normalizedData)) return null;
  if (resolved === path.join(dataDir, ".json")) return null;
  return resolved;
}
