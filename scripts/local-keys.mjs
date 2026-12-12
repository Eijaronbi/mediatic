#!/usr/bin/env node
// local-keys.mjs
// mediatic — LOCAL DEVELOPMENT ONLY.
//
// Reads the credentials a phone keeps in its own storage, so a deployment on
// the device never needs a person to copy a key by hand.
//
// The file is looked for in this order:
//   1. the path in MEDIATIC_KEYS_FILE
//   2. /mnt/sdcard/mediatic/keys.env
//   3. /mnt/sdcard/airdrop and work/gemini.txt
//   4. ~/.config/mediatic/keys.env
//
// Two shapes are understood:
//   KEY=value
//   a bare publishable or secret key on its own line
//
// Only the keys Mediatic needs are read. Everything else in the file is left
// alone.

import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const CREDENTIAL_KEYS = [
  "CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "CLERK_ISSUER",
  "SUPABASE_JWT_SECRET",
];

export function credentialFileCandidates(explicitPath = ""): string[] {
  const candidates = [
    explicitPath,
    "/mnt/sdcard/mediatic/keys.env",
    "/mnt/sdcard/airdrop and work/gemini.txt",
    join(homedir(), ".config/mediatic/keys.env"),
  ];

  return candidates.filter((path, index) => path.length > 0 && candidates.indexOf(path) === index);
}

/**
 * Extracts the values Mediatic understands from a credentials file.
 *
 * A bare `pk_test_…` line is the Clerk publishable key and a bare `sk_test_…`
 * line is the Clerk secret key, which is how a phone notes file usually keeps
 * them.
 */
export function parseCredentials(contents: string): Record<string, string> {
  const values: Record<string, string> = {};

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const assignment = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (assignment) {
      const key = assignment[1];
      const value = assignment[2].trim().replace(/^["']|["']$/g, "");
      if (CREDENTIAL_KEYS.includes(key) && value) values[key] = value;
      continue;
    }

    const publishable = /(pk_(?:test|live)_[A-Za-z0-9_-]+)/.exec(line);
    if (publishable && !values.CLERK_PUBLISHABLE_KEY) {
      values.CLERK_PUBLISHABLE_KEY = publishable[1];
      continue;
    }

    const secret = /(sk_(?:test|live)_[A-Za-z0-9_-]+)/.exec(line);
    if (secret && !values.CLERK_SECRET_KEY) {
      values.CLERK_SECRET_KEY = secret[1];
    }
  }

  return values;
}

/**
 * Finds the credentials on this machine.
 *
 * The first file that carries a publishable key wins, so a dedicated keys
 * file always beats a notes file that happens to mention Clerk.
 */
export function readLocalCredentials(explicitPath = ""): Record<string, string> {
  for (const path of credentialFileCandidates(explicitPath)) {
    try {
      if (!existsSync(path)) continue;
      const values = parseCredentials(readFileSync(path, "utf8"));
      if (Object.keys(values).length > 0) return values;
    } catch {
      // A file that cannot be read is simply not a source of credentials.
    }
  }

  return {};
}
