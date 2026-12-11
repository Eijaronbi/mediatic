#!/usr/bin/env node
// local-supabase-gateway.mjs
// mediatic — LOCAL DEVELOPMENT ONLY.
//
// Stands in for Supabase in a local stack. It exposes the GoTrue endpoints the
// API and the browser expect (/auth/v1/token, /auth/v1/user, /auth/v1/logout)
// and forwards every /rest/v1 request to PostgREST with the original headers,
// so the row-level-security behaviour is the same as in production.
//
// There is exactly one development user. It exists so the browser flow can be
// exercised end to end without a hosted Supabase project.

import { createServer } from "node:http";
import { createHmac } from "node:crypto";

const PORT = Number(process.env.PORT ?? 9999);
const REST_TARGET = process.env.REST_TARGET_URL ?? "http://postgrest:3000";
const SECRET = process.env.DEV_JWT_SECRET ?? "";
const USER_ID = process.env.DEV_USER_ID ?? "00000000-0000-4000-8000-000000000000";
const USER_EMAIL = process.env.DEV_USER_EMAIL ?? "operator@mediatic.local";
const USER_PASSWORD = process.env.DEV_USER_PASSWORD ?? "mediatic-dev-password";
const TEN_YEARS = 10 * 365 * 24 * 60 * 60;

const user = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: USER_EMAIL,
  email_confirmed_at: "2026-01-01T00:00:00Z",
  phone: "",
  confirmed_at: "2026-01-01T00:00:00Z",
  last_sign_in_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Local Operator" },
  identities: [],
  created_at: "2026-01-01T00:00:00Z",
  updated_at: new Date().toISOString(),
};

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function signJwt(claims) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify(claims));
  const signature = createHmac("sha256", SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function sessionToken() {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({
    sub: USER_ID,
    role: "authenticated",
    iss: "mediatic-local",
    aud: "authenticated",
    email: USER_EMAIL,
    iat: now,
    exp: now + 3600,
  });
}

function refreshToken() {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({
    sub: USER_ID,
    role: "authenticated",
    iss: "mediatic-local",
    aud: "authenticated",
    token_use: "refresh",
    iat: now,
    exp: now + TEN_YEARS,
  });
}

function json(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-application-name, x-client-info, x-supabase-api-version",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  });
  response.end(body);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function handleAuth(request, response, url) {
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-application-name, x-client-info, x-supabase-api-version",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    });
    response.end();
    return;
  }

  if (request.method === "POST" && url.pathname === "/auth/v1/token") {
    const grant = url.searchParams.get("grant_type") ?? "password";
    void readBody(request).then((raw) => {
      const body = raw.length > 0 ? safeParse(raw) : {};
      if (grant === "password" && body.password !== USER_PASSWORD) {
        json(response, 400, {
          error: "invalid_grant",
          error_description: "Invalid login credentials",
        });
        return;
      }
      json(response, 200, {
        access_token: sessionToken(),
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: refreshToken(),
        user,
      });
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/auth/v1/user") {
    const header = request.headers.authorization ?? "";
    if (!header.toLowerCase().startsWith("bearer ")) {
      json(response, 401, { message: "invalid claim: missing sub claim" });
      return;
    }
    json(response, 200, user);
    return;
  }

  if (request.method === "POST" && url.pathname === "/auth/v1/logout") {
    response.writeHead(204, { "Access-Control-Allow-Origin": "*" });
    response.end();
    return;
  }

  if (request.method === "GET" && url.pathname === "/auth/v1/health") {
    json(response, 200, { version: "local", name: "mediatic-local-auth" });
    return;
  }

  json(response, 404, { message: `No local auth route for ${request.method} ${url.pathname}` });
}

function safeParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function proxyRest(request, response, url) {
  const path = url.pathname.replace(/^\/rest\/v1/, "") || "/";
  const target = new URL(`${REST_TARGET}${path}${url.search}`);
  const headers = {};
  for (const [key, value] of Object.entries(request.headers)) {
    if (typeof value === "string") headers[key] = value;
  }
  headers.host = target.host;

  const body =
    request.method === "GET" || request.method === "HEAD" ? undefined : await readBody(request);

  try {
    const upstreamResponse = await fetch(target, {
      method: request.method,
      headers,
      body,
    });

    const buffer = Buffer.from(await upstreamResponse.arrayBuffer());
    const outHeaders = {};
    upstreamResponse.headers.forEach((value, key) => {
      outHeaders[key] = value;
    });
    outHeaders["access-control-allow-origin"] = "*";
    response.writeHead(upstreamResponse.status, outHeaders);
    response.end(buffer);
  } catch {
    json(response, 502, { message: "PostgREST is not reachable" });
  }
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (url.pathname.startsWith("/auth/")) {
    handleAuth(request, response, url);
    return;
  }

  if (url.pathname.startsWith("/rest/")) {
    void proxyRest(request, response, url);
    return;
  }

  if (url.pathname === "/health") {
    json(response, 200, { status: "ok", service: "mediatic-local-supabase" });
    return;
  }

  json(response, 404, { message: `No local route for ${request.method} ${url.pathname}` });
});

server.listen(PORT, () => {
  process.stdout.write(`mediatic local supabase gateway listening on ${PORT}\n`);
});
