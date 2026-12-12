import { describe, expect, it } from "vitest";
import { AgentRunner, AgentWorker } from "@mediatic/agents";
import type { PlannerLike, PlannerRequest, PlannerResult } from "@mediatic/agents";
import type { SupabaseAdminClient } from "@mediatic/database";
import { loadConfig } from "@mediatic/config";
import type { AppConfig } from "@mediatic/config";

type Operation = "select" | "insert" | "update";

type FilterKind = "eq" | "in" | "gte" | "lt";

interface Filter {
  kind: FilterKind;
  column: string;
  value: unknown;
}

interface FakeResult {
  data: unknown;
  error: { message: string } | null;
}

class FakeQuery implements PromiseLike<FakeResult> {
  private operation: Operation = "select";
  private payload: Record<string, unknown> | null = null;
  private filters: Filter[] = [];
  private limitCount: number | null = null;
  private orderColumn: string | null = null;
  private orderAscending = true;
  private singleResult = false;

  constructor(
    private readonly db: FakeDb,
    private readonly table: string,
  ) {}

  select(_columns: string): this {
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
    this.filters.push({ kind: "eq", column, value });
    return this;
  }

  in(column: string, value: unknown): this {
    this.filters.push({ kind: "in", column, value });
    return this;
  }

  gte(column: string, value: unknown): this {
    this.filters.push({ kind: "gte", column, value });
    return this;
  }

  lt(column: string, value: unknown): this {
    this.filters.push({ kind: "lt", column, value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orderColumn = column;
    this.orderAscending = options?.ascending ?? true;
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
  ): PromiseLike<FakeResult | TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute(): FakeResult {
    const rows = this.db.table(this.table);

    if (this.operation === "insert") {
      const row = { id: `row-${rows.length + 1}`, ...(this.payload ?? {}) };
      rows.push(row);
      return { data: this.singleResult ? row : [row], error: null };
    }

    const matching = rows.filter((row) => this.matches(row));

    if (this.operation === "update") {
      for (const row of matching) Object.assign(row, this.payload ?? {});
      return { data: this.singleResult ? (matching[0] ?? null) : matching, error: null };
    }

    let result = matching;

    if (this.orderColumn) {
      const column = this.orderColumn;
      result = [...result].sort((left, right) => {
        const a = String(left[column] ?? "");
        const b = String(right[column] ?? "");
        return this.orderAscending ? a.localeCompare(b) : b.localeCompare(a);
      });
    }

    if (this.limitCount !== null) result = result.slice(0, this.limitCount);

    return { data: this.singleResult ? (result[0] ?? null) : result, error: null };
  }

  private matches(row: Record<string, unknown>): boolean {
    return this.filters.every((filter) => {
      const actual = row[filter.column];

      if (filter.kind === "eq") return actual === filter.value;
      if (filter.kind === "in") return Array.isArray(filter.value) && filter.value.includes(actual);
      if (actual === undefined || actual === null) return false;
      if (filter.kind === "gte") return String(actual) >= String(filter.value);
      return String(actual) < String(filter.value);
    });
  }
}

class FakeDb {
  private readonly tables = new Map<string, Array<Record<string, unknown>>>();

  table(name: string): Array<Record<string, unknown>> {
    const existing = this.tables.get(name);
    if (existing) return existing;
    const created: Array<Record<string, unknown>> = [];
    this.tables.set(name, created);
    return created;
  }

  seed(table: string, row: Record<string, unknown>): void {
    this.table(table).push({ ...row });
  }

  rows(table: string): Array<Record<string, unknown>> {
    return this.table(table);
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }
}

class FakePlanner implements PlannerLike {
  lastRequest: PlannerRequest | null = null;

  constructor(private readonly respond: (request: PlannerRequest) => PlannerResult) {}

  async plan(request: PlannerRequest): Promise<PlannerResult> {
    this.lastRequest = request;
    return this.respond(request);
  }
}

function config(): AppConfig {
  return loadConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    ANTHROPIC_API_KEY: "test-key",
  });
}

function agentRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "agent-1",
    tenant_id: "tenant-1",
    workspace_id: "workspace-1",
    key: "copywriter",
    model: "claude-sonnet-5-5",
    instructions: "You are the copywriter.",
    tool_policy: { allow: [], deny: [], requireApproval: [] },
    requires_approval: true,
    ...overrides,
  };
}

function runRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "run-1",
    tenant_id: "tenant-1",
    workspace_id: "workspace-1",
    agent_id: "agent-1",
    status: "queued",
    input: { brief: "Write a post about the spring sale" },
    output: null,
    ...overrides,
  };
}

function runner(db: FakeDb, planner: PlannerLike): AgentRunner {
  return new AgentRunner({
    config: config(),
    db: db as unknown as SupabaseAdminClient,
    planner,
  });
}

function textPlan(text = "The plan is ready."): PlannerResult {
  return {
    text,
    toolCalls: [],
    usage: { inputTokens: 12, outputTokens: 34 },
    provider: "test",
    model: "test-model",
  };
}

describe("agent runner", () => {
  it("reports a plain answer as a finished run", async () => {
    const db = new FakeDb();
    db.seed("agents", agentRow());
    db.seed("agent_runs", runRow());

    const outcome = await runner(db, new FakePlanner(() => textPlan())).run("run-1");

    expect(outcome.status).toBe("succeeded");
    expect(db.rows("agent_runs")[0]?.status).toBe("succeeded");
    expect(db.rows("agent_runs")[0]?.output).toMatchObject({ summary: "The plan is ready." });
    expect(db.rows("tool_calls")).toHaveLength(0);
  });

  it("keeps a run waiting when a human decision is still needed", async () => {
    const db = new FakeDb();
    db.seed("agents", agentRow());
    db.seed("agent_runs", runRow());

    const planner = new FakePlanner((request) => ({
      ...textPlan("A finished post."),
      toolCalls: [
        {
          tool: request.toolDefinitions?.[0]?.name ?? "",
          arguments: { title: "Spring sale", body: "The shop is open.", objective: "traffic" },
        },
      ],
    }));

    const outcome = await runner(db, planner).run("run-1");

    expect(outcome.status).toBe("awaiting_approval");
    expect(db.rows("agent_runs")[0]?.status).toBe("awaiting_approval");

    const content = db.rows("content_items");
    expect(content).toHaveLength(1);
    expect(content[0]?.status).toBe("in_review");
    expect(content[0]?.title).toBe("Spring sale");

    const approvals = db.rows("approval_requests");
    expect(approvals).toHaveLength(1);
    expect(approvals[0]?.kind).toBe("content");
    expect(approvals[0]?.subject_type).toBe("content_item");
    expect(approvals[0]?.status).toBe("pending");
  });

  it("parks a publish call instead of reaching the platform", async () => {
    const db = new FakeDb();
    db.seed(
      "agents",
      agentRow({ key: "publisher", requires_approval: true, tool_policy: { allow: [], deny: [], requireApproval: [] } }),
    );
    db.seed("agent_runs", runRow());
    db.seed("integration_connections", {
      id: "conn-1",
      tenant_id: "tenant-1",
      workspace_id: "workspace-1",
      provider: "meta",
      platform: "meta",
      external_account_id: "page-1",
      scopes: [],
      status: "connected",
      token_expires_at: null,
      metadata: {},
    });

    const planner = new FakePlanner((request) => ({
      ...textPlan("Publishing."),
      toolCalls: [
        {
          tool: request.toolDefinitions?.find((definition) =>
            definition.name.includes("publish_post"),
          )?.name ?? "",
          arguments: { pageId: "page-1", message: "Hello" },
        },
      ],
    }));

    const outcome = await runner(db, planner).run("run-1");

    expect(outcome.status).toBe("awaiting_approval");

    const calls = db.rows("tool_calls");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.status).toBe("proposed");
    expect(calls[0]?.tool_name).toBe("meta.publish_post");

    const approvals = db.rows("approval_requests");
    expect(approvals).toHaveLength(1);
    expect(approvals[0]?.kind).toBe("content");
    expect(approvals[0]?.subject_type).toBe("tool_call");
  });

  it("never offers a model a tool name a model API would reject", async () => {
    const db = new FakeDb();
    db.seed(
      "agents",
      agentRow({ key: "publisher", tool_policy: { allow: [], deny: [], requireApproval: [] } }),
    );
    db.seed("agent_runs", runRow());
    db.seed("integration_connections", {
      id: "conn-1",
      tenant_id: "tenant-1",
      workspace_id: "workspace-1",
      provider: "meta",
      platform: "meta",
      external_account_id: "page-1",
      scopes: [],
      status: "connected",
      token_expires_at: null,
      metadata: {},
    });

    const planner = new FakePlanner(() => textPlan());
    await runner(db, planner).run("run-1");

    const names = planner.lastRequest?.toolDefinitions?.map((definition) => definition.name) ?? [];
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    }
  });

  it("does not offer tools for platforms the tenant has not connected", async () => {
    const db = new FakeDb();
    db.seed(
      "agents",
      agentRow({ key: "publisher", tool_policy: { allow: [], deny: [], requireApproval: [] } }),
    );
    db.seed("agent_runs", runRow());

    const planner = new FakePlanner(() => textPlan());
    await runner(db, planner).run("run-1");

    expect(planner.lastRequest?.toolDefinitions ?? []).toHaveLength(0);
  });
});

describe("agent worker", () => {
  it("claims a queued run and executes it", async () => {
    const db = new FakeDb();
    db.seed("agents", agentRow({ key: "analyst", requires_approval: false }));
    db.seed("agent_runs", runRow());

    const worker = new AgentWorker({
      config: config(),
      db: db as unknown as SupabaseAdminClient,
      runner: runner(db, new FakePlanner(() => textPlan("Numbers are in."))),
    });

    const claimed = await worker.tick();

    expect(claimed).toBe(1);
    expect(db.rows("agent_runs")[0]?.status).toBe("succeeded");
  });
});
