import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { newId } from "@mediatic/shared";
import { AgentRegistry, type AgentSpec } from "./registry.js";
import type { AgentRunner } from "./runner.js";

export interface PipelineInput {
  brief: string;
  objective: string;
  budgetCap?: number;
  channels?: string;
}

export interface PipelineStage {
  key: string;
  agentKey: string;
  runId: string;
  status: string;
  summary: string;
  contentItemIds: string[];
}

export interface PipelineApproval {
  id: string;
  kind: string;
  title: string;
  createdAt: string;
}

export interface PipelineState {
  pipelineId: string;
  tenantId: string;
  workspaceId: string;
  status: "waiting_for_owner" | "finished" | "failed";
  stages: PipelineStage[];
  pendingApprovals: PipelineApproval[];
  summary: string;
}

export interface PipelineOrchestratorOptions {
  config: AppConfig;
  db: SupabaseAdminClient;
  runner: AgentRunner;
  agentRegistry?: AgentRegistry;
}

/**
 * The stages of the advertising pipeline, in order.
 *
 * Each stage takes the work of the stage before it, so the copy is written
 * from the research and the creative is made from the copy. The stages before
 * the owner's review do the thinking; the stage after it does the publishing.
 */
export const ADS_PIPELINE_STAGES: ReadonlyArray<{ key: string; agentKey: string; review: boolean }> = [
  { key: "plan", agentKey: "strategist", review: false },
  { key: "research", agentKey: "researcher", review: false },
  { key: "copy", agentKey: "copywriter", review: false },
  { key: "creative", agentKey: "designer", review: false },
  { key: "publish", agentKey: "publisher", review: true },
  { key: "results", agentKey: "analyst", review: false },
];

const PREPARATION_STAGES = ADS_PIPELINE_STAGES.filter((stage) => !stage.review);
const RELEASE_STAGES = ADS_PIPELINE_STAGES.filter((stage) => stage.review);


/** How each stage is asked to do its part. */
const STAGE_PROMPTS: Record<
  string,
  (input: PipelineInput, summaries: Map<string, string>) => string
> = {
  plan: (input) =>
    [
      `Plan the advertising for this business. Objective: ${input.objective}. Budget cap: ${input.budgetCap ?? "not set"}. Channels: ${input.channels ?? "the channels the business has connected"}.`,
      `The business says: ${input.brief}`,
    ].join("\n\n"),

  research: (input, summaries) =>
    joinParts([
      "Research what this business needs to know before the advertising goes out.",
      `The business says: ${input.brief}`,
      labelled("The plan this research must support", summaries.get("plan")),
    ]),

  copy: (_input, summaries) =>
    joinParts([
      "Write the copy for this advertising campaign.",
      labelled("The plan", summaries.get("plan")),
      labelled("What the research found", summaries.get("research")),
    ]),

  creative: (_input, summaries) =>
    joinParts([
      "Create the images and the video for this advertising campaign. Make one image for the channel and one short video.",
      labelled("The copy it must go with", summaries.get("copy")),
    ]),

  publish: (_input, summaries) =>
    joinParts([
      "Publish the approved content and the campaigns from this pipeline.",
      labelled("The approved copy", summaries.get("copy")),
    ]),

  results: () => "Report what this advertising campaign did, in plain language.",
};

/** Puts a title above a piece of earlier work, when there is any. */
function labelled(title: string, text: string | undefined): string | null {
  if (!text || !text.trim()) return null;
  return `${title}:\n${text}`;
}

/** Joins the parts of an instruction and leaves out the empty ones. */
function joinParts(parts: Array<string | null>): string {
  return parts.filter((part): part is string => Boolean(part)).join("\n\n");
}

/**
 * Runs the pipeline for a business.
 *
 * The orchestrator keeps the state of a pipeline, so a pipeline that stops
 * for the owner's decision can be picked up later without starting again.
 */
export class PipelineOrchestrator {
  private readonly agentRegistry: AgentRegistry;

  constructor(private readonly options: PipelineOrchestratorOptions) {
    this.agentRegistry = options.agentRegistry ?? new AgentRegistry();
  }

  /**
   * Runs or continues the advertising pipeline.
   *
   * The stages that come before the owner's review run one after another. When
   * the pipeline reaches the review, it stops and reports what it is waiting
   * for. A later call picks it up and finishes the work.
   */
  async runAds(
    tenantId: string,
    workspaceId: string,
    input: PipelineInput,
    state?: PipelineState,
  ): Promise<PipelineState> {
    const pipelineId = state?.pipelineId ?? newId();
    const stages = state?.stages ?? [];
    const summaries = new Map(stages.map((stage) => [stage.key, stage.summary]));

    const preparation = await this.runStages(
      tenantId,
      workspaceId,
      input,
      stages,
      summaries,
      PREPARATION_STAGES,
    );
    if (preparation.failed) {
      return {
        pipelineId,
        tenantId,
        workspaceId,
        status: "failed",
        stages,
        pendingApprovals: [],
        summary: `The ${preparation.failed} step could not finish.`,
      };
    }

    const pending = await this.pendingApprovals(tenantId, stages);
    if (pending.length > 0) {
      return {
        pipelineId,
        tenantId,
        workspaceId,
        status: "waiting_for_owner",
        stages,
        pendingApprovals: pending,
        summary:
          "The plan, the copy and the creative are ready. They wait for your approval before anything goes out.",
      };
    }

    await this.runStages(tenantId, workspaceId, input, stages, summaries, RELEASE_STAGES);

    return {
      pipelineId,
      tenantId,
      workspaceId,
      status: "finished",
      stages,
      pendingApprovals: [],
      summary: [...summaries.values()].filter(Boolean).join("\n\n"),
    };
  }

  /** Runs the given stages that have not run yet. */
  private async runStages(
    tenantId: string,
    workspaceId: string,
    input: PipelineInput,
    stages: PipelineStage[],
    summaries: Map<string, string>,
    wanted: ReadonlyArray<{ key: string; agentKey: string }>,
  ): Promise<{ failed?: string }> {
    for (const stage of wanted) {
      if (stages.some((done) => done.key === stage.key)) continue;

      const result = await this.runStage(
        tenantId,
        workspaceId,
        stage.agentKey,
        this.promptFor(stage.key, input, summaries),
      );
      stages.push(result);

      if (result.status === "failed") return { failed: stage.key };
      if (result.summary) summaries.set(stage.key, result.summary);
    }

    return {};
  }

  /** Runs one stage and records what it produced. */
  private async runStage(
    tenantId: string,
    workspaceId: string,
    agentKey: string,
    prompt: string,
  ): Promise<PipelineStage> {
    const spec = this.agentRegistry.require(agentKey);
    const agentId = await this.ensureAgent(tenantId, workspaceId, spec);
    const runId = newId();

    await this.options.db.from("agent_runs").insert({
      id: runId,
      tenant_id: tenantId,
      workspace_id: workspaceId,
      agent_id: agentId,
      status: "queued",
      input: { brief: prompt },
    });

    const outcome = await this.options.runner.run(runId);
    const output = outcome.output ?? {};
    const summary = typeof output.summary === "string" ? output.summary : "";

    const contentItemIds = await this.contentItemsOf(runId);

    return {
      key: spec.key,
      agentKey,
      runId,
      status: outcome.status,
      summary,
      contentItemIds,
    };
  }

  /** Makes sure the business has a row for this agent. */
  private async ensureAgent(
    tenantId: string,
    workspaceId: string,
    spec: AgentSpec,
  ): Promise<string> {
    const { data } = await this.options.db
      .from("agents")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("workspace_id", workspaceId)
      .eq("key", spec.key)
      .maybeSingle();

    if (data) return data.id as string;

    const agentId = newId();
    const { error } = await this.options.db.from("agents").insert({
      id: agentId,
      tenant_id: tenantId,
      workspace_id: workspaceId,
      key: spec.key,
      name: spec.name,
      kind: spec.kind,
      status: "active",
      model: spec.defaultModel,
      instructions: spec.systemPrompt,
      tool_policy: spec.defaultPolicy,
      requires_approval: spec.requiresApproval,
      created_by: null,
    });

    if (error) throw error;
    return agentId;
  }

  /** The content a run produced. */
  private async contentItemsOf(runId: string): Promise<string[]> {
    const { data } = await this.options.db
      .from("content_items")
      .select("id")
      .eq("generated_by_run_id", runId);

    return (data ?? []).map((item) => item.id as string);
  }

  /** The approvals this pipeline is waiting for. */
  private async pendingApprovals(tenantId: string, stages: PipelineStage[]): Promise<PipelineApproval[]> {
    const runIds = stages.map((stage) => stage.runId).filter(Boolean);
    if (runIds.length === 0) return [];

    const { data } = await this.options.db
      .from("approval_requests")
      .select("id, kind, payload, created_at")
      .eq("tenant_id", tenantId)
      .eq("status", "pending")
      .in("requested_by_run_id", runIds);

    return (data ?? []).map((approval) => ({
      id: approval.id as string,
      kind: approval.kind as string,
      title: approvalTitle(approval.kind as string, approval.payload),
      createdAt: approval.created_at as string,
    }));
  }

  /** The instruction one stage receives. */
  private promptFor(
    stage: string,
    input: PipelineInput,
    summaries: Map<string, string>,
  ): string {
    const builder = STAGE_PROMPTS[stage];
    if (!builder) return "Report what this advertising campaign did, in plain language.";

    return builder(input, summaries);
  }
}

/** The short title an approval shows in the console. */
export function approvalTitle(kind: string, payload: unknown): string {
  if (kind === "media") return "A picture or a video to make";
  if (kind === "content") return "A piece of content to publish";
  if (kind === "campaign") return "A campaign to start";
  if (kind === "budget_change") return "A budget to change";

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const title = record.title;
    if (typeof title === "string" && title.trim()) return title.trim();
  }

  return "Something to approve";
}
