import { describe, expect, it } from "vitest";
import { CredentialStore, SecretBox } from "@mediatic/integrations";
import type { SupabaseAdminClient } from "@mediatic/database";
import { loadConfig } from "@mediatic/config";
import type { AppConfig } from "@mediatic/config";
import { NotFoundError } from "@mediatic/shared";

type FakeOperation = "select" | "insert" | "update";

interface FakeFilter {
  column: string;
  value: unknown;
}

interface FakeCall {
  table: string;
  operation: FakeOperation;
  columns: string | null;
  payload: Record<string, unknown> | null;
  filters: FakeFilter[];
}

interface FakeResult {
  data: unknown;
  error: { message: string } | null;
}

class FakeQuery implements PromiseLike<FakeResult> {
  private operation: FakeOperation = "select";
  private columns: string | null = null;
  private payload: Record<string, unknown> | null = null;
  private filters: FakeFilter[] = [];
  private limitCount: number | null = null;
  private singleResult = false;

  constructor(
    private readonly db: FakeDb,
    private readonly table: string,
  ) {}

  select(columns: string): this {
    this.columns = columns;
    return this;
  }

  insert(payload: Record<string, unknown>): this {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: Record<string, unknown>): this {
    this.operation = "update";
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  order(_column: string, _options?: { ascending?: boolean }): this {
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  async single(): Promise<FakeResult> {
    this.singleResult = true;
    return this.execute();
  }

  async maybeSingle(): Promise<FakeResult> {
    this.singleResult = true;
    return this.execute();
  }

  then<TResult1 = FakeResult, TResult2 = never>(
    onfulfilled?: ((value: FakeResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute(): FakeResult {
    this.db.calls.push({
      table: this.table,
      operation: this.operation,
      columns: this.columns,
      payload: this.payload,
      filters: this.filters.map((filter) => ({ ...filter })),
    });

    if (this.operation === "insert") {
      const row = { id: `row-${this.db.rows.length + 1}`, ...(this.payload ?? {}) };
      this.db.rows.push(row);
      return { data: this.singleResult ? row : [row], error: null };
    }

    const matching = this.db.rows.filter((row) =>
      this.filters.every((filter) => row[filter.column] === filter.value),
    );

    if (this.operation === "update") {
      const updated: Array<Record<string, unknown>> = [];
      for (const row of matching) {
        Object.assign(row, this.payload ?? {});
        updated.push(row);
      }
      return { data: this.singleResult ? (updated[0] ?? null) : updated, error: null };
    }

    const limited = this.limitCount === null ? matching : matching.slice(0, this.limitCount);
    return { data: this.singleResult ? (limited[0] ?? null) : limited, error: null };
  }
}

class FakeDb {
  readonly calls: FakeCall[] = [];
  readonly rows: Array<Record<string, unknown>> = [];

  seed(row: Record<string, unknown>): void {
    this.rows.push({ ...row });
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }

  lastCall(operation: FakeOperation): FakeCall | undefined {
    for (let index = this.calls.length - 1; index >= 0; index -= 1) {
      const call = this.calls[index];
      if (call && call.operation === operation) return call;
    }
    return undefined;
  }
}

const encryptionKey = Buffer.alloc(32, 7).toString("base64");

function config(overrides: NodeJS.ProcessEnv = {}): AppConfig {
  return loadConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    ENCRYPTION_KEY: encryptionKey,
    ...overrides,
  });
}

function store(db: FakeDb, overrides: NodeJS.ProcessEnv = {}): CredentialStore {
  return new CredentialStore(db as unknown as SupabaseAdminClient, config(overrides));
}

function connectionRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "conn-1",
    tenant_id: "tenant-1",
    workspace_id: "workspace-1",
    provider: "meta",
    platform: "meta",
    external_account_id: "account-1",
    scopes: ["pages_show_list"],
    status: "connected",
    token_ciphertext: null,
    token_iv: null,
    token_auth_tag: null,
    token_expires_at: null,
    metadata: {},
    ...overrides,
  };
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("expected a non-empty string value");
  }
  return value;
}

function requiredPayload(call: FakeCall | undefined): Record<string, unknown> {
  if (!call || !call.payload) throw new Error("the credential store did not record a write");
  return call.payload;
}

describe("credential storage", () => {
  it("stores the access token and the refresh token encrypted, never in plaintext", async () => {
    const db = new FakeDb();
    const credentials = store(db);

    await credentials.storeTokens("conn-1", {
      accessToken: "access-token-plaintext",
      refreshToken: "refresh-token-plaintext",
    });

    const payload = requiredPayload(db.lastCall("update"));
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain("access-token-plaintext");
    expect(serialized).not.toContain("refresh-token-plaintext");
    expect(payload.token_ciphertext).not.toBe(payload.token_refresh_ciphertext);

    const box = new SecretBox(encryptionKey);
    expect(
      box.decrypt({
        ciphertext: requiredString(payload.token_ciphertext),
        iv: requiredString(payload.token_iv),
        authTag: requiredString(payload.token_auth_tag),
      }),
    ).toBe("access-token-plaintext");
    expect(
      box.decrypt({
        ciphertext: requiredString(payload.token_refresh_ciphertext),
        iv: requiredString(payload.token_refresh_iv),
        authTag: requiredString(payload.token_refresh_auth_tag),
      }),
    ).toBe("refresh-token-plaintext");
  });

  it("clears the state hash, the expiry and the code verifier when the tokens are stored", async () => {
    const db = new FakeDb();
    const credentials = store(db);

    await credentials.storeTokens("conn-1", { accessToken: "access-token-plaintext" });

    const payload = requiredPayload(db.lastCall("update"));

    expect(payload.oauth_state_hash).toBeNull();
    expect(payload.oauth_state_expires_at).toBeNull();
    expect(payload.oauth_code_verifier).toBeNull();
  });

  it("clears a stale refresh token when the new token set carries none", async () => {
    const db = new FakeDb();
    const credentials = store(db);

    await credentials.storeTokens("conn-1", { accessToken: "access-token-plaintext" });

    const payload = requiredPayload(db.lastCall("update"));

    expect(payload.token_refresh_ciphertext).toBeNull();
    expect(payload.token_refresh_iv).toBeNull();
    expect(payload.token_refresh_auth_tag).toBeNull();
  });

  it("stores the PKCE verifier encrypted, never in plaintext", async () => {
    const db = new FakeDb();
    const credentials = store(db);

    await credentials.createPendingConnection({
      tenantId: "tenant-1",
      workspaceId: "workspace-1",
      provider: "meta",
      platform: "meta",
      externalAccountId: "account-1",
      oauthStateHash: "state-hash-value",
      oauthStateExpiresAt: "2026-02-01T00:00:00.000Z",
      oauthCodeVerifier: "pkce-verifier-plaintext",
    });

    const payload = requiredPayload(db.lastCall("insert"));

    expect(JSON.stringify(payload)).not.toContain("pkce-verifier-plaintext");
    expect(payload.oauth_state_hash).toBe("state-hash-value");

    const envelope = JSON.parse(requiredString(payload.oauth_code_verifier)) as {
      ciphertext: string;
      iv: string;
      authTag: string;
    };
    expect(new SecretBox(encryptionKey).decrypt(envelope)).toBe("pkce-verifier-plaintext");
  });

  it("does not reset a connected connection to pending when a new authorization starts", async () => {
    const db = new FakeDb();
    db.seed(
      connectionRow({
        status: "connected",
        token_ciphertext: "stored-ciphertext",
        token_iv: "stored-iv",
        token_auth_tag: "stored-auth-tag",
      }),
    );
    const credentials = store(db);

    const connection = await credentials.createPendingConnection({
      tenantId: "tenant-1",
      workspaceId: "workspace-1",
      provider: "meta",
      platform: "meta",
      externalAccountId: "account-1",
      oauthStateHash: "new-state-hash",
      oauthStateExpiresAt: "2026-02-01T00:00:00.000Z",
    });

    const payload = requiredPayload(db.lastCall("update"));

    expect(payload.status).toBeUndefined();
    expect(payload.token_ciphertext).toBeUndefined();
    expect(payload.token_iv).toBeUndefined();
    expect(payload.token_auth_tag).toBeUndefined();
    expect(payload.oauth_state_hash).toBe("new-state-hash");
    expect(connection.status).toBe("connected");
    expect(connection.token_ciphertext).toBe("stored-ciphertext");
  });
});

describe("credential resolution", () => {
  it("never resolves a connection that belongs to another tenant", async () => {
    const db = new FakeDb();
    db.seed(connectionRow({ tenant_id: "tenant-a" }));
    const credentials = store(db);

    await expect(credentials.resolve("tenant-b", "meta", "conn-1")).rejects.toThrow(NotFoundError);

    const select = db.lastCall("select");
    if (!select) throw new Error("the credential store did not record a select");
    expect(
      select.filters.some((filter) => filter.column === "tenant_id" && filter.value === "tenant-b"),
    ).toBe(true);
    expect(select.filters.some((filter) => filter.column === "id" && filter.value === "conn-1")).toBe(
      true,
    );
  });

  it("refuses to resolve a connection whose status is not connected", async () => {
    const db = new FakeDb();
    db.seed(connectionRow({ status: "pending" }));
    const credentials = store(db);

    await expect(credentials.resolve("tenant-1", "meta", "conn-1")).rejects.toThrow(NotFoundError);
  });

  it("allows a connection in the error state when verification statuses are allowed", async () => {
    const db = new FakeDb();
    const access = new SecretBox(encryptionKey).encrypt("tenant-access-token");
    db.seed(
      connectionRow({
        status: "error",
        token_ciphertext: access.ciphertext,
        token_iv: access.iv,
        token_auth_tag: access.authTag,
      }),
    );
    const credentials = store(db);

    const resolved = await credentials.resolve("tenant-1", "meta", "conn-1", {
      allowStatuses: ["connected", "error"],
    });

    expect(resolved.connectionId).toBe("conn-1");
    expect(resolved.credentials.accessToken).toBe("tenant-access-token");
  });

  it("prefers the token the tenant supplied over the deployment api key", async () => {
    const db = new FakeDb();
    const access = new SecretBox(encryptionKey).encrypt("tenant-supplied-token");
    db.seed(
      connectionRow({
        provider: "ayrshare",
        platform: "ayrshare",
        token_ciphertext: access.ciphertext,
        token_iv: access.iv,
        token_auth_tag: access.authTag,
      }),
    );
    const credentials = store(db, { AYRSHARE_API_KEY: "deployment-api-key" });

    const resolved = await credentials.resolve("tenant-1", "ayrshare", "conn-1");

    expect(resolved.credentials.accessToken).toBe("tenant-supplied-token");
    expect(resolved.credentials.apiKey).toBe("tenant-supplied-token");
  });
});
