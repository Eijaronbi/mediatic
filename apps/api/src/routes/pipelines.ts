import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { PipelineOrchestrator, type PipelineState } from "@mediatic/agents";
import { resolveMembership } from "@mediatic/database";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import type { AgentRuntime } from "../runtime.js";
import { requireUser } from "../lib/auth.js";

const tenantParams = z.object({ tenantId: z.string().uuid() });

const pipelineBody = z.object({
  objective: z.string().min(1).max(120).default("awareness"),
  brief: z.string().min(1).max(8000),
  budgetCap: z.number().nonnegative().optional(),
  channels: z.string().max(200).optional(),
  pipelineId: z.string().uuid().optional(),
});

export function registerPipelineRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
  runtime: AgentRuntime,
): void {
  const orchestrator = new PipelineOrchestrator({
    config,
    db,
    runner: runtime.runner,
  });

  app.post("/v1/tenants/:tenantId/pipelines/ads", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);
    const input = pipelineBody.parse(request.body ?? {});

    await resolveMembership(user.client, tenantId, user.id);

    const { data: workspace } = await db
      .from("workspaces")
      .select("id")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const workspaceId = workspace?.id as string | undefined;
    if (!workspaceId) {
      return {
        pipeline: {
          pipelineId: "",
          status: "failed",
          summary: "This business has no workspace yet, so the pipeline cannot run.",
          stages: [],
          pendingApprovals: [],
        },
      };
    }

    const previous = input.pipelineId ? await loadPipeline(db, tenantId, input.pipelineId) : undefined;
    const pipeline = await orchestrator.runAds(
      tenantId,
      workspaceId,
      {
        brief: input.brief,
        objective: input.objective,
        ...(input.budgetCap !== undefined ? { budgetCap: input.budgetCap } : {}),
        ...(input.channels ? { channels: input.channels } : {}),
      },
      previous,
    );

    await savePipeline(db, tenantId, workspaceId, pipeline, input);

    return { pipeline };
  });

  app.get("/v1/tenants/:tenantId/pipelines", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await db
      .from("automation_runs")
      .select("id, kind, status, input, output, created_at, updated_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw error;
    return { pipelines: data ?? [] };
  });
}

/** Loads the state of a pipeline that is waiting for the owner. */
async function loadPipeline(
  db: SupabaseAdminClient,
  tenantId: string,
  pipelineId: string,
): Promise<PipelineState | undefined> {
  const { data } = await db
    .from("automation_runs")
    .select("id, tenant_id, workspace_id, status, input, output")
    .eq("tenant_id", tenantId)
    .eq("id", pipelineId)
    .maybeSingle();

  if (!data) return undefined;

  const output = (data.output ?? {}) as Partial<PipelineState>;

  return {
    pipelineId: data.id as string,
    tenantId: data.tenant_id as string,
    workspaceId: data.workspace_id as string,
    status: (data.status as PipelineState["status"]) ?? "waiting_for_owner",
    stages: output.stages ?? [],
    pendingApprovals: output.pendingApprovals ?? [],
    summary: typeof output.summary === "string" ? output.summary : "",
  };
}

/** Stores the state of a pipeline so it can be continued later. */
async function savePipeline(
  db: SupabaseAdminClient,
  tenantId: string,
  workspaceId: string,
  pipeline: PipelineState,
  input: z.infer<typeof pipelineBody>,
): Promise<void> {
  const now = new Date().toISOString();

  if (pipeline.pipelineId) {
    const { error } = await db
      .from("automation_runs")
      .update({
        status: pipeline.status,
        output: pipeline,
        updated_at: now,
      })
      .eq("id", pipeline.pipelineId)
      .eq("tenant_id", tenantId);

    if (error) throw error;
    return;
  }

  const { error } = await db.from("automation_runs").insert({
    id: pipeline.pipelineId,
    tenant_id: tenantId,
    workspace_id: workspaceId,
    kind: "ads",
    status: pipeline.status,
    input: {
      objective: input.objective,
      brief: input.brief,
      budgetCap: input.budgetCap ?? null,
      channels: input.channels ?? null,
    },
    output: pipeline,
    updated_at: now,
  });

  if (error) throw error;
}
