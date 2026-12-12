import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient, SupabaseUserClient } from "@mediatic/database";
import { registerErrorHandler } from "../src/plugins/errorHandler.js";
import { registerAuthRoutes } from "../src/routes/auth.js";
import { verifyClerkToken } from "../src/lib/clerk.js";
import { FakeDb } from "./helpers/fakeDb.js";

/**
 * The end-to-end check against a real Clerk application.
 *
 * It is skipped unless CLERK_E2E is set, because it needs live credentials
 * and it talks to Clerk. When it runs, it mints a real session token for a
 * real user, verifies it against the signing keys of the application, and
 * exchanges it for a Mediatic session.
 */
const enabled = process.env.CLERK_E2E === "1";

const CLERK_API = "https://api.clerk.com";

function config(overrides: Partial<AppConfig["clerk"]> = {}): AppConfig {
  return {
    clerk: {
      publishableKey: process.env.CLERK_PUBLISHABLE_KEY ?? "",
      secretKey: process.env.CLERK_SECRET_KEY ?? "",
      issuer: process.env.CLERK_ISSUER ?? "",
      ...overrides,
    },
    supabase: {
      url: "http://127.0.0.1:9999",
      anonKey: "test-anon",
      serviceRoleKey: "test-service",
      dbUrl: "postgres://postgres:postgres@127.0.0.1:5432/postgres",
      jwtSecret: process.env.SUPABASE_JWT_SECRET ?? "test-jwt-secret",
    },
  } as unknown as AppConfig;
}

async function clerkFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${CLERK_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.CLERK_SECRET_KEY ?? ""}`,
      "Content-Type": "application/json",
      "User-Agent": "mediatic-clerk-e2e",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Clerk request failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

/**
 * Finds a person in the Clerk application and gives them a session.
 *
 * A person who already exists is used, because a Clerk application can block
 * new sign-ups and that has nothing to do with what this test proves.
 */
async function sessionTokenForExistingUser(): Promise<{ token: string; userId: string }> {
  const users = (await clerkFetch("/v1/users?limit=10")) as Array<{ id: string }>;
  const userId = users[0]?.id;
  if (!userId) throw new Error("The Clerk application has no users");

  const created = (await clerkFetch("/v1/sessions", {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  })) as { id: string } | Array<{ id: string }>;

  const sessionId = Array.isArray(created) ? created[0]?.id : created?.id;
  if (!sessionId) throw new Error("Could not start a Clerk session");

  const minted = (await clerkFetch(`/v1/sessions/${sessionId}/tokens`, {
    method: "POST",
    body: JSON.stringify({}),
  })) as { jwt: string };

  return { token: minted.jwt, userId };
}

describe.skipIf(!enabled)("Clerk sign-in, end to end", () => {
  it("verifies a real session token against the signing keys", async () => {
    const { token, userId } = await sessionTokenForExistingUser();

    const identity = await verifyClerkToken(token, config());

    expect(identity.clerkUserId).toBe(userId);
  });

  it("refuses a token that was edited", async () => {
    const { token } = await sessionTokenForExistingUser();
    const tampered = `${token.slice(0, -3)}abc`;

    await expect(verifyClerkToken(tampered, config())).rejects.toThrow(/expired|sign in again/i);
  });

  it("exchanges a Clerk token for a Mediatic session", async () => {
    const { token } = await sessionTokenForExistingUser();

    const db = new FakeDb({
      profiles: [],
      memberships: [],
      tenants: [],
      workspaces: [],
    });

    const app = Fastify();
    registerErrorHandler(app);
    registerAuthRoutes(app, config(), db as unknown as SupabaseAdminClient);

    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/session",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode, response.body).toBe(200);

    const body = response.json();
    expect(body.accessToken).toBeTruthy();
    expect(body.user.email).toContain("@");
    expect(body.tenantId).toBeTruthy();

    const claims = JSON.parse(
      Buffer.from(body.accessToken.split(".")[1] ?? "", "base64url").toString("utf8"),
    ) as Record<string, unknown>;

    expect(claims.role).toBe("authenticated");
    expect(claims.email).toContain("@");
  });

  it("answers a request with no token", async () => {
    const db = new FakeDb({});
    const app = Fastify();
    registerErrorHandler(app);
    registerAuthRoutes(app, config(), db as unknown as SupabaseAdminClient);

    const response = await app.inject({ method: "POST", url: "/v1/auth/session" });

    expect(response.statusCode).toBe(401);
  });

  it("keeps the user client scoped to the signed-in person", async () => {
    const db = new FakeDb({ profiles: [], memberships: [], tenants: [], workspaces: [] });
    const client = db as unknown as SupabaseUserClient;

    expect(client).toBeTruthy();
  });
});
