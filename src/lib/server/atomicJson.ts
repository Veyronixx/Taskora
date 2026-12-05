import fs from "node:fs/promises";
import path from "node:path";
import type { StoredPayload } from "@/lib/taskState";

export async function readJsonFile(filePath: string): Promise<StoredPayload | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as StoredPayload;
  } catch (e: unknown) {
    const code = e && typeof e === "object" && "code" in e ? (e as NodeJS.ErrnoException).code : "";
    if (code === "ENOENT") return null;
    return null;
  }
}

export async function atomicWriteJson(filePath: string, data: StoredPayload): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const payload = JSON.stringify(data, null, 2);
  const tmp = path.join(dir, `.tmp-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  await fs.writeFile(tmp, payload, "utf8");
  await fs.rename(tmp, filePath);
}

const queues = new Map<string, Promise<unknown>>();

/**
 * Read, change and write one user's file in a per-file queue, so the web save, the Shortcut and the
 * cron jobs never write over each other's changes. `fn` gets the current file; return null to skip writing.
 * shortcut: in-memory queue, correct while the app runs as one Node process (one systemd service); needs a file lock if it is ever clustered.
 */
export async function updateJsonFile(
  filePath: string,
  fn: (current: StoredPayload | null) => StoredPayload | null | Promise<StoredPayload | null>,
): Promise<StoredPayload | null> {
  const run = (queues.get(filePath) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const next = await fn(await readJsonFile(filePath));
      if (next) await atomicWriteJson(filePath, next);
      return next;
    });
  queues.set(filePath, run);
  try {
    return await run;
  } finally {
    if (queues.get(filePath) === run) queues.delete(filePath);
  }
}
