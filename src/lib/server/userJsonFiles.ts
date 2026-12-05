import fs from "node:fs/promises";
import path from "node:path";
import { getDataDir } from "@/lib/server/userDataPaths";

/** Absolute paths to user `*.json` data files (excludes dotfiles). */
export async function listUserDataJsonPaths(): Promise<string[]> {
  const dir = getDataDir();
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && e.name.endsWith(".json") && !e.name.startsWith("."))
      .map((e) => path.join(dir, e.name));
  } catch {
    return [];
  }
}
