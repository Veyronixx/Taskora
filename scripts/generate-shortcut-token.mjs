#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const email = process.argv[2];
if (!email) {
  console.error("Usage: node scripts/generate-shortcut-token.mjs <email>");
  process.exit(1);
}

const AUTH_DIR = path.join(process.cwd(), "data", "_auth");
const TOKENS_FILE = path.join(AUTH_DIR, "shortcut-tokens.json");

async function main() {
  await fs.mkdir(AUTH_DIR, { recursive: true });

  let tokens = {};
  try {
    tokens = JSON.parse(await fs.readFile(TOKENS_FILE, "utf8"));
  } catch {
    // belum ada file, mulai baru
  }

  for (const [existingToken, record] of Object.entries(tokens)) {
    if (record.email.toLowerCase() === email.toLowerCase()) {
      delete tokens[existingToken];
      console.log("Token lama untuk email ini di-revoke.");
    }
  }

  const token = randomBytes(32).toString("hex");
  tokens[token] = { email: email.toLowerCase(), createdAt: Date.now() };

  const tmp = path.join(AUTH_DIR, `.tmp-${Date.now()}.json`);
  await fs.writeFile(tmp, JSON.stringify(tokens, null, 2), "utf8");
  await fs.rename(tmp, TOKENS_FILE);

  console.log("\nShortcut token untuk:", email);
  console.log("Token:", token);
  console.log("\nMasukkan token ini sebagai header x-shortcut-token di Shortcut iPhone.");
}

main().catch((err) => {
  console.error("Gagal generate token:", err);
  process.exit(1);
});
