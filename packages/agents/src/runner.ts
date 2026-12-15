import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import { CredentialStore, IntegrationRegistry } from "@mediatic/integrations";
import { AppError, newId, toAppError, type ToolPolicy } from "@mediatic/shared";
import { AgentRegistry, type AgentSpec } from "./registry.js";
import { ToolExecutor, type ToolExecutionResult } from "./executor.js";
import { Planner, type PlannerLike } from "./planner.js";
import { resolveRunnableModel } from "./model.js";
import { evaluatePolicy, extractRequestedSpend } from "./guards.js";
import {
  findMediaTool,
  findResolvedTool,
  fromModelToolName,
  mediaToolDefinitions,
  mediaToolsFor,
  policyToolForEndpoint,
  resolveAgentTools,
  SUBMIT_CONTENT_MODEL_NAME,
  SUBMIT_CONTENT_TOOL,
  submitContentToolDefinition,
  type MediaTool,
  type MediaToolKind,
  type ResolvedTool,
} from "./toolCatalogue.js";

export interface AgentRunnerOptions {
  config: AppConfig;
  db: SupabaseAdminClient;
  registry?: IntegrationRegistry;
  agentRegistry?: AgentRegistry;
  credentialStore?: CredentialStore;
  planner?: PlannerLike;
}

export type AgentRunStatus = "succeeded" | "failed" | "awaiting_approval" | "skipped";

export interface AgentRunOutcome {
  runId: string;
  status: AgentRunStatus;
  output: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
}

/** One entry of the plan, as it is shown in the console. */
export interface PlanEntry {
  toolCallId?: string;
  tool: string;
  policyTool?: string;
  provider?: string;
  status: string;
  arguments?: Record<string, unknown>;
  contentItemId?: string;
  error?: string;
}

interface AgentRunRow {
  id: string;
  tenant_id: string;
  workspace_id: string;
  agent_id: string;
  status: string;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
}

interface AgentRow {
  id: string;
  key: string;
  model: string;
  instructions: string | null;
  tool_policy: ToolPolicy | null;
  requires_approval: boolean;
}

interface ToolCallRow {
  id: string;
  tool_name: string;
  provider: string;
  arguments: Record<string, unknown> | null;
  status: string;
  error_message: string | null;
}

interface ApprovalRow {
  id: string;
  kind: string;
  subject_type: string;
  subject_id: string | null;
  status: string;
}

type ToolCallStatus = "proposed" | "approved" | "executed" | "failed" | "rejected";

/**
 * Runs an agent from beginning to end.
 *
 * The runner owns the lifecycle of a run: it plans, it records what was
 * proposed, it parks anything that needs a human decision, and it reports the
 * outcome. It never decides on its own that a write is allowed; the policy
 * and the executor make that call.
 */
export class AgentRunner {
  private readonly config: AppConfig;
  private readonly db: SupabaseAdminClient;
  private readonly registry: IntegrationRegistry;
  private readonly agentRegistry: AgentRegistry;
  private readonly credentials: CredentialStore;
  private readonly planner: PlannerLike;
  private readonly executor: ToolExecutor;

  constructor(options: AgentRunnerOptions) {
    this.config = options.config;
    this.db = options.db;
    this.registry = options.registry ?? new IntegrationRegistry(options.config);
    this.agentRegistry = options.agentRegistry ?? new AgentRegistry();
    this.credentials = options.credentialStore ?? new CredentialStore(options.db, options.config);
    this.planner = options.planner ?? new Planner(options.config);
    this.executor = new ToolExecutor({
      config: options.config,
      db: options.db,
      registry: this.registry,
      agentRegistry: this.agentRegistry,
      credentialStore: this.credentials,
    });
  }

  /**
   * Executes one run.
   *
   * A run that is already finished is left alone, so a second worker picking
   * up the same row cannot overwrite the result of the first.
   */
  async run(runId: string): Promise<AgentRunOutcome> {
    const run = await this.loadRun(runId);
    if (!run) {
      return {
        runId,
        status: "skipped",
        output: {},
        errorCode: "NOT_FOUND",
        errorMessage: `Run ${runId} was not found`,
      };
    }

    if (run.status !== "queued" && run.status !== "running") {
      return { runId, status: "skipped", output: run.output ?? {} };
    }

    try {
      return await this.execute(run);
    } catch (error) {
      const appError = toAppError(error);
      await this.updateRun(run.id, {
        status: "failed",
        error_code: appError.code,
        error_message: appError.message,
        finished_at: new Date().toISOString(),
      });

      return {
        runId: run.id,
        status: "failed",
        output: run.output ?? {},
        errorCode: appError.code,
        errorMessage: appError.message,
      };
    }
  }

  private async execute(run: AgentRunRow): Promise<AgentRunOutcome> {
    const agent = await this.loadAgent(run.agent_id);
    if (!agent) {
      throw new AppError("NOT_FOUND", `Agent ${run.agent_id} was not found`);
    }

    const spec = this.agentRegistry.get(agent.key);
    if (!spec) {
      throw new AppError("NOT_FOUND", `Unknown agent "${agent.key}"`);
    }

    const policy = mergePolicy(spec, agent.tool_policy);
    const existingCalls = await this.loadToolCalls(run.id);

    if (existingCalls.length > 0) {
      return this.resume(run, agent, spec, policy, existingCalls);
    }

    return this.plan(run, agent, spec, policy);
  }

  /** Plans a fresh run and acts on the plan. */
  private async plan(
    run: AgentRunRow,
    agent: AgentRow,
    spec: AgentSpec,
    policy: ToolPolicy,
  ): Promise<AgentRunOutcome> {
    const tools = await this.resolveTools(spec, policy, run.tenant_id);
    const model = resolveRunnableModel(this.config, agent.model);

    const definitions = tools.map((tool) => ({
      name: tool.modelName,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));

    const producesContent = spec.kind === "copywriter";
    if (producesContent) definitions.push(submitContentToolDefinition());
    definitions.push(...mediaToolDefinitions(spec));

    const systemPrompt = agent.instructions?.trim() || spec.systemPrompt;
    const userPrompt = buildUserPrompt(run.input);

    await recordAudit(this.db, {
      tenantId: run.tenant_id,
      actorId: null,
      actorType: "agent",
      action: "agent.run.started",
      targetType: "agent_run",
      targetId: run.id,
      metadata: { agentKey: spec.key, model: model.model },
    });

    const plan = await this.planner.plan({
      agent: spec,
      systemPrompt,
      userPrompt,
      allowedTools: definitions.map((definition) => definition.name),
      toolDefinitions: definitions,
      model: model.model,
    });

    const entries: PlanEntry[] = [];
    const ready: Array<{ tool: string; arguments: Record<string, unknown>; policyTool: string }> = [];

    const mediaTools = mediaToolsFor(spec);

    for (const call of plan.toolCalls) {
      if (call.tool === SUBMIT_CONTENT_MODEL_NAME || call.tool === SUBMIT_CONTENT_TOOL) {
        await this.submitContent(run, agent, call.arguments, entries);
        continue;
      }

      const mediaTool = findMediaTool(mediaTools, call.tool);
      if (mediaTool) {
        await this.requestMedia(run, agent, spec, mediaTool, call.arguments, entries);
        continue;
      }

      const tool = this.findTool(tools, call.tool);
      if (!tool) {
        entries.push({ tool: call.tool, status: "unknown_tool", error: "No connected platform serves this tool" });
        continue;
      }

      const decision = evaluatePolicy(tool.policyTool, policy);
      if (!decision.allowed) {
        const reason = decision.reason ?? `tool "${tool.policyTool}" is not permitted`;
        await this.insertToolCall(run, tool.qualifiedName, tool.provider, call.arguments, "failed", reason);
        entries.push({
          tool: tool.qualifiedName,
          policyTool: tool.policyTool,
          provider: tool.provider,
          status: "failed",
          arguments: call.arguments,
          error: reason,
        });
        continue;
      }

      if (decision.requiresApproval || tool.requiresApproval) {
        const toolCallId = await this.insertToolCall(
          run,
          tool.qualifiedName,
          tool.provider,
          call.arguments,
          "proposed",
        );

        await this.insertApproval(run, {
          kind: approvalKindFor(tool.policyTool),
          subjectType: "tool_call",
          subjectId: toolCallId,
          payload: {
            tool: tool.qualifiedName,
            policyTool: tool.policyTool,
            provider: tool.provider,
            arguments: call.arguments,
            agentKey: spec.key,
            model: plan.model,
            summary: plan.text,
          },
        });

        entries.push({
          toolCallId,
          tool: tool.qualifiedName,
          policyTool: tool.policyTool,
          provider: tool.provider,
          status: "proposed",
          arguments: call.arguments,
        });
        continue;
      }

      ready.push({ tool: tool.qualifiedName, arguments: call.arguments, policyTool: tool.policyTool });
      entries.push({
        tool: tool.qualifiedName,
        policyTool: tool.policyTool,
        provider: tool.provider,
        status: "planned",
        arguments: call.arguments,
      });
    }

    if (ready.length > 0) {
      const counters = await this.guardrailCounters(run.tenant_id);
      const results = await this.executor.executeTools({
        tenantId: run.tenant_id,
        workspaceId: run.workspace_id,
        agentKey: spec.key,
        runId: run.id,
        policy,
        invocations: ready.map((invocation) => ({
          tool: invocation.tool,
          arguments: invocation.arguments,
          policyTool: invocation.policyTool,
        })),
        actionsToday: counters.actionsToday,
        spendToday: counters.spendToday,
      });

      applyResults(entries, results);
    }

    return this.finalize(run, spec, entries, {
      summary: plan.text,
      usage: plan.usage,
      provider: plan.provider,
      model: plan.model,
    });
  }

  /**
   * Continues a run that was waiting for a human decision.
   *
   * The plan is not made again: the calls the human approved are executed,
   * the calls still waiting stay waiting, and the outcome is reported.
   */
  private async resume(
    run: AgentRunRow,
    agent: AgentRow,
    spec: AgentSpec,
    policy: ToolPolicy,
    calls: ToolCallRow[],
  ): Promise<AgentRunOutcome> {
    const entries: PlanEntry[] = calls.map((call) => ({
      toolCallId: call.id,
      tool: call.tool_name,
      provider: call.provider,
      status: call.status,
      arguments: call.arguments ?? {},
      ...(call.error_message ? { error: call.error_message } : {}),
    }));

    const approved = calls.filter((call) => call.status === "approved");
    const mediaTools = mediaToolsFor(spec);
    const mediaApproved = approved.filter((call) => findMediaTool(mediaTools, call.tool_name));

    for (const call of mediaApproved) {
      const tool = findMediaTool(mediaTools, call.tool_name);
      if (!tool) continue;

      try {
        const { jobId } = await this.createMediaJob(
          run,
          tool.kind,
          (call.arguments ?? {}) as Record<string, unknown>,
        );
        await this.db
          .from("tool_calls")
          .update({ status: "executed", result: { renderJobId: jobId } })
          .eq("id", call.id);

        const entry = entries.find((candidate) => candidate.toolCallId === call.id);
        if (entry) entry.status = "executed";
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        await this.db
          .from("tool_calls")
          .update({ status: "failed", error_message: message })
          .eq("id", call.id);

        const entry = entries.find((candidate) => candidate.toolCallId === call.id);
        if (entry) {
          entry.status = "failed";
          entry.error = message;
        }
      }
    }

    const platformApproved = approved.filter((call) => !findMediaTool(mediaTools, call.tool_name));

    if (platformApproved.length > 0) {
      const counters = await this.guardrailCounters(run.tenant_id);
      const results = await this.executor.executeTools({
        tenantId: run.tenant_id,
        workspaceId: run.workspace_id,
        agentKey: spec.key,
        runId: run.id,
        policy,
        invocations: platformApproved.map((call) => ({
          tool: call.tool_name,
          arguments: (call.arguments ?? {}) as Record<string, unknown>,
          policyTool: policyToolForEndpoint(this.registry, spec, call.tool_name) ?? call.tool_name,
          approved: true,
          toolCallId: call.id,
        })),
        actionsToday: counters.actionsToday,
        spendToday: counters.spendToday,
      });

      applyResults(entries, results);
    }

    const previous = run.output ?? {};

    return this.finalize(run, spec, entries, {
      summary: typeof previous.summary === "string" ? previous.summary : "",
      usage: (previous.usage as { inputTokens: number; outputTokens: number } | undefined) ?? {
        inputTokens: 0,
        outputTokens: 0,
      },
      provider: typeof previous.provider === "string" ? previous.provider : "",
      model: typeof previous.model === "string" ? previous.model : agent.model,
    });
  }

  /**
   * Writes the outcome of a run.
   *
   * A run with a pending approval waits. A run with a refused approval fails,
   * because the work it was asked to do will not happen.
   */
  private async finalize(
    run: AgentRunRow,
    spec: AgentSpec,
    entries: PlanEntry[],
    detail: {
      summary: string;
      usage: { inputTokens: number; outputTokens: number };
      provider: string;
      model: string;
    },
  ): Promise<AgentRunOutcome> {
    const approvals = await this.loadApprovals(run.id);
    const pending = approvals.filter((approval) => approval.status === "pending");
    const refused = approvals.filter((approval) => approval.status === "rejected");
    const failures = entries.filter((entry) => entry.status === "failed");

    const output = {
      ...(run.output ?? {}),
      summary: detail.summary || (run.output?.summary as string | undefined) || "",
      plan: entries,
      usage: detail.usage,
      provider: detail.provider,
      model: detail.model,
      agentKey: spec.key,
    };

    let status: AgentRunStatus = "succeeded";
    let errorCode: string | undefined;
    let errorMessage: string | undefined;

    if (pending.length > 0) {
      status = "awaiting_approval";
    } else if (refused.length > 0) {
      status = "failed";
      errorCode = "APPROVAL_REJECTED";
      errorMessage = "A required approval was refused";
    } else if (failures.length > 0) {
      status = "failed";
      errorCode = "TOOL_FAILED";
      errorMessage = failures[0]?.error ?? "A tool call failed";
    }

    const patch: Record<string, unknown> = {
      status,
      output,
      token_usage: detail.usage,
      error_code: errorCode ?? null,
      error_message: errorMessage ?? null,
    };

    if (status !== "awaiting_approval") {
      patch.finished_at = new Date().toISOString();
    }

    await this.updateRun(run.id, patch);

    await recordAudit(this.db, {
      tenantId: run.tenant_id,
      actorId: null,
      actorType: "agent",
      action: `agent.run.${status}`,
      targetType: "agent_run",
      targetId: run.id,
      metadata: {
        agentKey: spec.key,
        pendingApprovals: pending.length,
        failedCalls: failures.length,
      },
    });

    return {
      runId: run.id,
      status,
      output,
      ...(errorCode ? { errorCode } : {}),
      ...(errorMessage ? { errorMessage } : {}),
    };
  }

  /** Writes a content item and, when the agent needs review, an approval. */
  private async submitContent(
    run: AgentRunRow,
    agent: AgentRow,
    args: Record<string, unknown>,
    entries: PlanEntry[],
  ): Promise<void> {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const body = typeof args.body === "string" ? args.body.trim() : "";

    if (!title || !body) {
      entries.push({
        tool: SUBMIT_CONTENT_TOOL,
        status: "failed",
        error: "A content item needs both a title and a body",
      });
      return;
    }

    const objective = typeof args.objective === "string" ? args.objective.trim() : "awareness";
    const platforms = Array.isArray(args.platforms)
      ? args.platforms.filter((platform): platform is string => typeof platform === "string")
      : [];
    const contentFormat = typeof args.content_format === "string" ? args.content_format.trim() : "";
    const mediaAssetIds = Array.isArray(args.media_asset_ids)
      ? args.media_asset_ids.filter((id): id is string => typeof id === "string")
      : [];
    const needsReview = agent.requires_approval;
    const contentItemId = newId();

    const metadata: Record<string, unknown> = { agentKey: agent.key };
    if (contentFormat) metadata.content_format = contentFormat;
    if (mediaAssetIds.length > 0) metadata.media_asset_ids = mediaAssetIds;

    const { error } = await this.db.from("content_items").insert({
      id: contentItemId,
      tenant_id: run.tenant_id,
      workspace_id: run.workspace_id,
      title,
      body,
      objective,
      status: needsReview ? "in_review" : "draft",
      platforms,
      generated_by_run_id: run.id,
      metadata,
    });

    if (error) {
      entries.push({
        tool: SUBMIT_CONTENT_TOOL,
        status: "failed",
        error: error.message,
      });
      return;
    }

    await this.insertToolCall(run, SUBMIT_CONTENT_TOOL, "mediatic", args, "executed", undefined, {
      contentItemId,
      status: needsReview ? "in_review" : "draft",
    });

    if (needsReview) {
      await this.insertApproval(run, {
        kind: "content",
        subjectType: "content_item",
        subjectId: contentItemId,
        payload: {
          contentItemId,
          title,
          objective,
          platforms,
          ...(contentFormat ? { contentFormat } : {}),
          ...(mediaAssetIds.length > 0 ? { mediaAssetIds } : {}),
          agentKey: agent.key,
        },
      });
    }

    entries.push({
      tool: SUBMIT_CONTENT_TOOL,
      status: "executed",
      contentItemId,
    });
  }

  /**
   * Handles a request for an image, a video or a picture of a website.
   *
   * A role that must check with the owner first raises an approval and waits;
   * the job is only queued once the owner says yes. A role that may act on its
   * own queues the job straight away.
   */
  private async requestMedia(
    run: AgentRunRow,
    agent: AgentRow,
    spec: AgentSpec,
    tool: MediaTool,
    args: Record<string, unknown>,
    entries: PlanEntry[],
  ): Promise<void> {
    const needsReview = agent.requires_approval || spec.requiresApproval;

    if (needsReview) {
      const toolCallId = await this.insertToolCall(run, tool.tool, "mediatic", args, "proposed");
      await this.insertApproval(run, {
        kind: "media",
        subjectType: "tool_call",
        subjectId: toolCallId,
        payload: {
          tool: tool.tool,
          mediaKind: tool.kind,
          arguments: args,
          agentKey: spec.key,
          model: agent.model,
          summary: tool.description,
        },
      });

      entries.push({
        toolCallId,
        tool: tool.tool,
        provider: "mediatic",
        status: "proposed",
        arguments: args,
      });
      return;
    }

    const toolCallId = await this.insertToolCall(run, tool.tool, "mediatic", args, "proposed");

    try {
      const { jobId } = await this.createMediaJob(run, tool.kind, args);
      await this.db
        .from("tool_calls")
        .update({ status: "executed", result: { renderJobId: jobId } })
        .eq("id", toolCallId);

      entries.push({
        toolCallId,
        tool: tool.tool,
        provider: "mediatic",
        status: "executed",
        arguments: args,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      await this.db
        .from("tool_calls")
        .update({ status: "failed", error_message: message })
        .eq("id", toolCallId);

      entries.push({
        toolCallId,
        tool: tool.tool,
        provider: "mediatic",
        status: "failed",
        arguments: args,
        error: message,
      });
    }
  }

  /**
   * Queues a render job with the media service.
   *
   * The job is linked to the content this run produced, so the finished asset
   * lands on the right piece of content when the render ends.
   */
  private async createMediaJob(
    run: AgentRunRow,
    kind: MediaToolKind,
    args: Record<string, unknown>,
  ): Promise<{ jobId: string }> {
    const brief = typeof args.brief === "string" ? args.brief.trim() : "";
    if (!brief) throw new Error("That request has no description, so there is nothing to make");

    const payload: Record<string, unknown> = {
      tenantId: run.tenant_id,
      kind,
      brief,
      requestedByRunId: run.id,
    };

    if (typeof args.title === "string") payload.title = args.title.slice(0, 200);
    if (typeof args.format === "string") payload.format = args.format.slice(0, 60);
    if (typeof args.aspectRatio === "string") payload.aspectRatio = args.aspectRatio.slice(0, 20);
    if (typeof args.siteUrl === "string" && args.siteUrl.trim()) {
      payload.siteUrl = args.siteUrl.trim();
    }

    const response = await fetch(`${this.apiBaseUrl()}/v1/internal/media/render-jobs`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.config.media.serviceToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`The media service did not accept the job (status ${response.status})`);
    }

    const body = (await response.json()) as { job?: { id?: string } };
    const jobId = body.job?.id;
    if (!jobId) throw new Error("The media service did not return a job");

    await this.linkJobToRunContent(run, jobId);
    return { jobId };
  }

  /** Adds a render job to the content this run produced. */
  private async linkJobToRunContent(run: AgentRunRow, jobId: string): Promise<void> {
    const { data: items } = await this.db
      .from("content_items")
      .select("id, metadata")
      .eq("tenant_id", run.tenant_id)
      .eq("generated_by_run_id", run.id);

    for (const item of items ?? []) {
      const metadata = (item.metadata ?? {}) as Record<string, unknown>;
      const existing = Array.isArray(metadata.media_render_job_ids)
        ? (metadata.media_render_job_ids as string[])
        : [];
      const merged = Array.from(new Set([...existing, jobId]));

      await this.db
        .from("content_items")
        .update({ metadata: { ...metadata, media_render_job_ids: merged } })
        .eq("id", item.id);
    }
  }

  private apiBaseUrl(): string {
    return this.config.http.apiBaseUrl.replace(/\/+$/, "");
  }

  /** The tools an agent may call, limited to the tenant's connected platforms. */
  private async resolveTools(
    spec: AgentSpec,
    policy: ToolPolicy,
    tenantId: string,
  ): Promise<ResolvedTool[]> {
    const providers = await this.connectedProviders(tenantId);
    const tools = resolveAgentTools(this.registry, spec, { providers });

    return tools.filter((tool) => evaluatePolicy(tool.policyTool, policy).allowed);
  }

  /** The providers this tenant has a live connection for. */
  private async connectedProviders(tenantId: string): Promise<string[]> {
    const connections = await this.credentials.listConnections(tenantId);
    const providers = new Set<string>();

    for (const connection of connections) {
      if (connection.status === "connected") providers.add(connection.provider);
    }

    return [...providers];
  }

  /** How many actions and how much spend this tenant has committed today. */
  private async guardrailCounters(
    tenantId: string,
  ): Promise<{ actionsToday: number; spendToday: number }> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const { data, error } = await this.db
      .from("tool_calls")
      .select("arguments, status")
      .eq("tenant_id", tenantId)
      .gte("created_at", startOfDay.toISOString())
      .limit(1000);

    if (error) throw error;

    const rows = (data ?? []) as Array<{ arguments: Record<string, unknown> | null; status: string }>;
    const executed = rows.filter((row) => row.status === "executed");

    return {
      actionsToday: executed.length,
      spendToday: executed.reduce(
        (total, row) => total + (extractRequestedSpend(row.arguments ?? {}) ?? 0),
        0,
      ),
    };
  }

  private findTool(tools: ResolvedTool[], name: string): ResolvedTool | undefined {
    return (
      findResolvedTool(tools, name) ?? findResolvedTool(tools, fromModelToolName(name, this.registry))
    );
  }

  private async loadRun(runId: string): Promise<AgentRunRow | null> {
    const { data, error } = await this.db
      .from("agent_runs")
      .select("id, tenant_id, workspace_id, agent_id, status, input, output")
      .eq("id", runId)
      .maybeSingle();

    if (error) throw error;
    return (data as AgentRunRow | null) ?? null;
  }

  private async loadAgent(agentId: string): Promise<AgentRow | null> {
    const { data, error } = await this.db
      .from("agents")
      .select("id, key, model, instructions, tool_policy, requires_approval")
      .eq("id", agentId)
      .maybeSingle();

    if (error) throw error;
    return (data as AgentRow | null) ?? null;
  }

  private async loadToolCalls(runId: string): Promise<ToolCallRow[]> {
    const { data, error } = await this.db
      .from("tool_calls")
      .select("id, tool_name, provider, arguments, status, error_message")
      .eq("run_id", runId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (data ?? []) as ToolCallRow[];
  }

  private async loadApprovals(runId: string): Promise<ApprovalRow[]> {
    const { data, error } = await this.db
      .from("approval_requests")
      .select("id, kind, subject_type, subject_id, status")
      .eq("requested_by_run_id", runId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (data ?? []) as ApprovalRow[];
  }

  private async insertToolCall(
    run: AgentRunRow,
    toolName: string,
    provider: string,
    args: Record<string, unknown>,
    status: ToolCallStatus,
    errorMessage?: string,
    result?: Record<string, unknown>,
  ): Promise<string> {
    const id = newId();

    const { error } = await this.db.from("tool_calls").insert({
      id,
      run_id: run.id,
      tenant_id: run.tenant_id,
      tool_name: toolName,
      provider,
      arguments: args,
      status,
      result: result ?? null,
      error_message: errorMessage ?? null,
    });

    if (error) {
      throw new AppError("INTERNAL_ERROR", "Failed to record tool call", { cause: error });
    }

    return id;
  }

  private async insertApproval(
    run: AgentRunRow,
    approval: {
      kind: "content" | "campaign" | "budget_change" | "media";
      subjectType: string;
      subjectId: string;
      payload: Record<string, unknown>;
    },
  ): Promise<string> {
    const id = newId();

    const { error } = await this.db.from("approval_requests").insert({
      id,
      tenant_id: run.tenant_id,
      workspace_id: run.workspace_id,
      kind: approval.kind,
      subject_type: approval.subjectType,
      subject_id: approval.subjectId,
      status: "pending",
      payload: approval.payload,
      requested_by_run_id: run.id,
    });

    if (error) {
      throw new AppError("INTERNAL_ERROR", "Failed to raise approval request", { cause: error });
    }

    return id;
  }

  private async updateRun(runId: string, patch: Record<string, unknown>): Promise<void> {
    const { error } = await this.db.from("agent_runs").update(patch).eq("id", runId);

    if (error) {
      throw new AppError("INTERNAL_ERROR", "Failed to update agent run", { cause: error });
    }
  }
}

/**
 * Combines the agent's stored policy with the policy its role implies.
 *
 * A role that must ask before it publishes says so in its spec. The tenant
 * may tighten that, but never loosen it by accident, so the approval list is
 * the union of both.
 */
export function mergePolicy(spec: AgentSpec, stored: ToolPolicy | null): ToolPolicy {
  const base = spec.defaultPolicy;
  const maxDailyActions = stored?.maxDailyActions ?? base.maxDailyActions;
  const maxDailySpend = stored?.maxDailySpend ?? base.maxDailySpend;

  const policy: ToolPolicy = {
    allow: stored?.allow ?? base.allow,
    deny: stored?.deny ?? base.deny,
    requireApproval: [
      ...new Set([...(stored?.requireApproval ?? base.requireApproval), ...spec.approvalTools]),
    ],
  };

  if (maxDailyActions !== undefined) policy.maxDailyActions = maxDailyActions;
  if (maxDailySpend !== undefined) policy.maxDailySpend = maxDailySpend;

  return policy;
}

/** Which kind of approval a call needs. */
export function approvalKindFor(policyTool: string): "content" | "campaign" | "budget_change" {
  if (policyTool === "update_budget") return "budget_change";
  if (policyTool === "create_campaign" || policyTool === "pause_campaign") return "campaign";
  return "content";
}

/** Turns the run input into the instruction the model receives. */
export function buildUserPrompt(input: Record<string, unknown> | null): string {
  const brief = typeof input?.brief === "string" ? input.brief.trim() : "";
  const parts: string[] = [];

  if (brief) parts.push(brief);

  const rest = Object.fromEntries(
    Object.entries(input ?? {}).filter(([key, value]) => key !== "brief" && value !== undefined),
  );

  if (Object.keys(rest).length > 0) {
    parts.push(`Context:\n${JSON.stringify(rest, null, 2)}`);
  }

  return parts.join("\n\n") || "No brief was provided. Tell the owner what you need in order to start.";
}

/** Writes the result of an executed call back into the plan. */
function applyResults(entries: PlanEntry[], results: ToolExecutionResult[]): void {
  for (const result of results) {
    const entry = entries.find((candidate) => candidate.tool === result.tool);
    if (!entry) {
      entries.push({
        tool: result.tool,
        provider: result.provider,
        status: result.status,
        ...(result.error ? { error: result.error.message } : {}),
      });
      continue;
    }

    entry.status = result.status;
    if (result.toolCallId) entry.toolCallId = result.toolCallId;
    if (result.error) entry.error = result.error.message;
  }
}
