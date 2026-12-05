#!/usr/bin/env node
// dev-keys.mjs
// mediatic — LOCAL DEVELOPMENT ONLY.
//
// Signs the JWTs a local Supabase-compatible stack needs: an anonymous key and
// a service-role key, both signed with the local development secret. The
// signed values are written as environment lines so they can be appended to a
// local .env file. They grant access to a local database and nothing else.

import { createHmac } from "node:crypto";

const TEN_YEARS = 10 * 365 * 24 * 60 * 60;

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

export function signJwt(claims, secret) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify(claims));
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

export function baseClaims(role) {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub: "00000000-0000-4000-8000-000000000000",
    role,
    iss: "mediatic-local",
    aud: "authenticated",
    iat: now,
    exp: now + TEN_YEARS,
    jti: `mediatic-local-${role}`,
  };
}

function main() {
  const secret = process.env.DEV_JWT_SECRET;

  if (!secret || secret.length < 16) {
    process.stderr.write("DEV_JWT_SECRET must be set to a value of at least 16 characters\n");
    process.exit(1);
  }

  const anon = signJwt(baseClaims("anon"), secret);
  const service = signJwt(baseClaims("service_role"), secret);

  process.stdout.write(`SUPABASE_ANON_KEY=${anon}\n`);
  process.stdout.write(`SUPABASE_SERVICE_ROLE_KEY=${service}\n`);
}

if (process.argv[1] && process.argv[1].endsWith("dev-keys.mjs")) {
  main();
}
