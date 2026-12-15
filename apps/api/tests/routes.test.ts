import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";
import { UnauthenticatedError } from "@mediatic/shared";
import type { SupabaseAdminClient, SupabaseUserClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import { registerErrorHandler } from "../src/plugins/errorHandler.js";
import { registerTenantRoutes } from "../src/routes/tenants.js";
import { registerApprovalRoutes } from "../src/routes/approvals.js";
import type { AgentRuntime } from "../src/runtime.js";
import { FakeDb } from "./helpers/fakeDb.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const TENANT_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT_ID = "44444444-4444-4444-8444-444444444444";
const APPROVAL_ID = "55555555-5555-4555-8555-555555555555";

function buildApp(db: FakeDb, user: { id: string; email: string } | null): FastifyInstance {
  const app = Fastify();
  registerErrorHandler(app);

  app.decorate("authenticate", async (request) => {
    if (!user) throw new UnauthenticatedError("Missing bearer token");
    request.user = {
      id: user.id,
      email: user.email,
      client: db as unknown as SupabaseUserClient,
    };
  });

  const runtime = { worker: null } as unknown as AgentRuntime;

  registerTenantRoutes(app, testConfig(), db as unknown as SupabaseAdminClient);
  registerApprovalRoutes(app, db as unknown as SupabaseAdminClient, runtime);

  return app;
}

function testConfig(): AppConfig {
  return {
    site: { adminEmails: ["owner@example.com"], connectorProviders: ["meta"], connectorChannels: ["facebook", "instagram"] },
  } as unknown as AppConfig;
}

function seed(): FakeDb {
  return new FakeDb({
    memberships: [
      { tenant_id: TENANT_ID, user_id: USER_ID, role: "owner", tenants: { id: TENANT_ID, name: "Northwind", slug: "northwind" } },
      { tenant_id: OTHER_TENANT_ID, user_id: OTHER_USER_ID, role: "owner", tenants: { id: OTHER_TENANT_ID, name: "Elsewhere", slug: "elsewhere" } },
    ],
    tenants: [
      { id: TENANT_ID, name: "Northwind", slug: "northwind", status: "active", plan: "pro" },
      { id: OTHER_TENANT_ID, name: "Elsewhere", slug: "elsewhere", status: "active", plan: "pro" },
    ],
    workspaces: [
      { id: "66666666-6666-4666-8666-666666666666", tenant_id: TENANT_ID, name: "Default workspace", timezone: "UTC", default_currency: "USD" },
    ],
    approval_requests: [
      {
        id: APPROVAL_ID,
        tenant_id: TENANT_ID,
        kind: "content",
        subject_type: "content_item",
        subject_id: "77777777-7777-4777-8777-777777777777",
        status: "pending",
        payload: { title: "Spring collection" },
        requested_by: USER_ID,
        decided_by: null,
        decided_at: null,
        reason: null,
        created_at: "2026-12-12T10:00:00.000Z",
      },
    ],
  });
}

describe("tenant routes", () => {
  it("refuses a request with no signed-in user", async () => {
    const app = buildApp(seed(), null);
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}` });

    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("UNAUTHENTICATED");
  });

  it("refuses a tenant the caller does not belong to", async () => {
    const app = buildApp(seed(), { id: OTHER_USER_ID, email: "other@example.com" });
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}` });

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe("FORBIDDEN");
  });

  it("returns a tenant to one of its members", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}` });

    expect(response.statusCode).toBe(200);
    expect(response.json().tenant.name).toBe("Northwind");
  });

  it("lists only the businesses the caller belongs to", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({ method: "GET", url: "/v1/me" });

    expect(response.statusCode).toBe(200);
    expect(response.json().tenants).toHaveLength(1);
    expect(response.json().tenants[0].id).toBe(TENANT_ID);
  });

  it("marks the site owner on the signed-in profile", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({ method: "GET", url: "/v1/me" });

    expect(response.statusCode).toBe(200);
    expect(response.json().isSiteAdmin).toBe(true);
  });

  it("does not mark other signed-in people as the site owner", async () => {
    const app = buildApp(seed(), { id: OTHER_USER_ID, email: "other@example.com" });
    const response = await app.inject({ method: "GET", url: "/v1/me" });

    expect(response.statusCode).toBe(200);
    expect(response.json().isSiteAdmin).toBe(false);
  });

  it("returns only the spaces inside the tenant that was asked for", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}/workspaces` });

    expect(response.statusCode).toBe(200);
    expect(response.json().workspaces).toHaveLength(1);
    expect(response.json().workspaces[0].tenant_id).toBeUndefined();
  });
});

describe("approval routes", () => {
  it("lists the approvals waiting inside one tenant", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}/approvals` });

    expect(response.statusCode).toBe(200);
    expect(response.json().approvals).toHaveLength(1);
    expect(response.json().approvals[0].status).toBe("pending");
  });

  it("keeps a caller out of another tenant's approvals", async () => {
    const app = buildApp(seed(), { id: OTHER_USER_ID, email: "other@example.com" });
    const response = await app.inject({ method: "GET", url: `/v1/tenants/${TENANT_ID}/approvals` });

    expect(response.statusCode).toBe(403);
  });

  it("records a decision and marks the request approved", async () => {
    const db = seed();
    const app = buildApp(db, { id: USER_ID, email: "owner@example.com" });

    const response = await app.inject({
      method: "POST",
      url: `/v1/tenants/${TENANT_ID}/approvals/${APPROVAL_ID}/decision`,
      payload: { decision: "approved", reason: "Looks good" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().approval.status).toBe("approved");

    const row = db.tables.approval_requests?.[0];
    expect(row?.status).toBe("approved");
    expect(row?.decided_by).toBe(USER_ID);
    expect(row?.reason).toBe("Looks good");
  });

  it("refuses a decision from a role that cannot approve", async () => {
    const db = seed();
    const membership = db.tables.memberships?.find((row) => row.user_id === USER_ID);
    if (membership) membership.role = "viewer";

    const app = buildApp(db, { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({
      method: "POST",
      url: `/v1/tenants/${TENANT_ID}/approvals/${APPROVAL_ID}/decision`,
      payload: { decision: "approved" },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe("FORBIDDEN");
  });

  it("answers a decision for an approval it cannot find", async () => {
    const app = buildApp(seed(), { id: USER_ID, email: "owner@example.com" });
    const response = await app.inject({
      method: "POST",
      url: `/v1/tenants/${TENANT_ID}/approvals/88888888-8888-4888-8888-888888888888/decision`,
      payload: { decision: "approved" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });
});
