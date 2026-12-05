#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const email = process.argv[2];
const appUrl = process.argv[3] || "https://app.yourdomain.com";

if (!email) {
  console.error("Usage: node scripts/generate-invite.mjs <email> [app-url]");
  process.exit(1);
}

const AUTH_DIR = path.join(process.cwd(), "data", "_auth");
const INVITES_FILE = path.join(AUTH_DIR, "invites.json");
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

async function main() {
  await fs.mkdir(AUTH_DIR, { recursive: true });

  let invites = {};
  try {
    invites = JSON.parse(await fs.readFile(INVITES_FILE, "utf8"));
  } catch {
    // belum ada file, mulai baru
  }

  const token = randomBytes(24).toString("hex");
  invites[token] = {
    email: email.toLowerCase(),
    expiresAt: Date.now() + INVITE_TTL_MS,
    used: false,
  };

  const tmp = path.join(AUTH_DIR, `.tmp-${Date.now()}.json`);
  await fs.writeFile(tmp, JSON.stringify(invites, null, 2), "utf8");
  await fs.rename(tmp, INVITES_FILE);

  console.log("Invite dibuat untuk:", email);
  console.log("Berlaku 24 jam.");
  console.log("\nKirim link ini ke user (lewat Telegram/WA, JANGAN lewat email/SMS publik):");
  console.log(`${appUrl}/register?email=${encodeURIComponent(email)}&token=${token}`);
}

main().catch((err) => {
  console.error("Gagal generate invite:", err);
  process.exit(1);
});
