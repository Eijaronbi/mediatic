import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";
import { UnauthenticatedError } from "@mediatic/shared";
import type { SupabaseAdminClient, SupabaseUserClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import { registerErrorHandler } from "../src/plugins/errorHandler.js";
import { registerDeletionRequestRoutes } from "../src/routes/deletion-requests.js";
import { FakeDb } from "./helpers/fakeDb.js";

const ADMIN_EMAIL = "owner@example.com";
const REQUEST_ID = "88888888-8888-4888-8888-888888888888";

function buildApp(
  db: FakeDb,
  user: { id: string; email: string } | null,
): FastifyInstance {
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

  registerDeletionRequestRoutes(app, testConfig(), db as unknown as SupabaseAdminClient);

  return app;
}

function testConfig(): AppConfig {
  return {
    site: {
      adminEmails: [ADMIN_EMAIL],
      connectorProviders: ["meta"],
      connectorChannels: ["facebook", "instagram"],
      contactEmail: "owner@example.com",
    },
    email: {
      apiKey: "",
      senderEmail: "owner@example.com",
      senderName: "mediatic",
      recipient: "owner@example.com",
    },
  } as unknown as AppConfig;
}

function seed(): FakeDb {
  return new FakeDb({
    profiles: [{ id: "user-1", email: "person@example.com" }],
    data_deletion_requests: [
      {
        id: REQUEST_ID,
        requester_email: "person@example.com",
        scope: "all",
        details: null,
        status: "received",
        notes: null,
        created_at: "2026-12-16T10:00:00.000Z",
        updated_at: "2026-12-16T10:00:00.000Z",
      },
    ],
  });
}

describe("deletion requests", () => {
  it("records a request from someone without an account and returns a reference", async () => {
    const db = seed();
    const app = buildApp(db, null);

    const response = await app.inject({
      method: "POST",
      url: "/v1/deletion-requests",
      payload: { email: "newcomer@example.com", scope: "meta_data" },
    });

    expect(response.statusCode).toBe(202);
    const body = response.json() as { received: boolean; requestId: string | null };
    expect(body.received).toBe(true);
    expect(body.requestId).not.toBeNull();

    const stored = db.tables.data_deletion_requests ?? [];
    const created = stored.find((row) => row.requester_email === "newcomer@example.com");
    expect(created?.scope).toBe("meta_data");
    expect(created?.status).toBe("received");
  });

  it("keeps a filled hidden field from reaching the database", async () => {
    const db = seed();
    const app = buildApp(db, null);

    const response = await app.inject({
      method: "POST",
      url: "/v1/deletion-requests",
      payload: { email: "bot@example.com", website: "http://spam.example" },
    });

    expect(response.statusCode).toBe(202);
    const stored = db.tables.data_deletion_requests ?? [];
    expect(stored.some((row) => row.requester_email === "bot@example.com")).toBe(false);
  });

  it("refuses an address that is not an email address", async () => {
    const app = buildApp(seed(), null);

    const response = await app.inject({
      method: "POST",
      url: "/v1/deletion-requests",
      payload: { email: "not-an-address" },
    });

    expect(response.statusCode).toBe(422);
  });

  it("shows the state of a request to the person who made it", async () => {
    const app = buildApp(seed(), null);

    const response = await app.inject({
      method: "GET",
      url: `/v1/deletion-requests/status?email=person@example.com&requestId=${REQUEST_ID}`,
    });

    expect(response.statusCode).toBe(200);
    expect((response.json() as { status: string }).status).toBe("received");
  });

  it("does not show a request to somebody else", async () => {
    const app = buildApp(seed(), null);

    const response = await app.inject({
      method: "GET",
      url: `/v1/deletion-requests/status?email=someone@example.com&requestId=${REQUEST_ID}`,
    });

    expect(response.statusCode).toBe(404);
  });

  it("lists the requests for the site owner", async () => {
    const app = buildApp(seed(), { id: "admin-1", email: ADMIN_EMAIL });

    const response = await app.inject({
      method: "GET",
      url: "/v1/deletion-requests",
    });

    expect(response.statusCode).toBe(200);
    const body = response.json() as { requests: Array<{ requester_email: string }> };
    expect(body.requests).toHaveLength(1);
    expect(body.requests[0]?.requester_email).toBe("person@example.com");
  });

  it("does not list the requests for an ordinary member", async () => {
    const app = buildApp(seed(), { id: "user-2", email: "person@example.com" });

    const response = await app.inject({
      method: "GET",
      url: "/v1/deletion-requests",
    });

    expect(response.statusCode).toBe(200);
    expect((response.json() as { requests: unknown[] }).requests).toHaveLength(0);
  });

  it("records the outcome of a request for the site owner", async () => {
    const db = seed();
    const app = buildApp(db, { id: "admin-1", email: ADMIN_EMAIL });

    const response = await app.inject({
      method: "PATCH",
      url: `/v1/deletion-requests/${REQUEST_ID}`,
      payload: { status: "completed", notes: "Workspace and connection removed." },
    });

    expect(response.statusCode).toBe(200);
    const row = (db.tables.data_deletion_requests ?? []).find(
      (entry) => entry.id === REQUEST_ID,
    );
    expect(row?.status).toBe("completed");
    expect(row?.notes).toBe("Workspace and connection removed.");
  });
});
