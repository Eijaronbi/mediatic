import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { approvalDecisionSchema } from "@mediatic/shared";
import { assertCanApprove, resolveMembership } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import { requireUser } from "../lib/auth.js";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AgentRuntime } from "../runtime.js";
import { PipelineOrchestrator, type PipelineInput, type PipelineState } from "@mediatic/agents";
import type { AppConfig } from "@mediatic/config";

interface ApprovalRow {
  id: string;
  kind: string;
  subject_type: string;
  subject_id: string | null;
  status: string;
  requested_by_run_id: string | null;
}

export function registerApprovalRoutes(
  app: FastifyInstance,
  db: SupabaseAdminClient,
  runtime: AgentRuntime,
  config?: AppConfig,
): void {
  const orchestrator = config
    ? new PipelineOrchestrator({ config, db, runner: runtime.runner })
    : null;
  const tenantParams = z.object({ tenantId: z.string().uuid() });
  const approvalParams = z.object({ tenantId: z.string().uuid(), approvalId: z.string().uuid() });

  app.get("/v1/tenants/:tenantId/approvals", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("approval_requests")
      .select(
        "id, kind, subject_type, subject_id, status, payload, requested_by, decided_by, decided_at, reason, created_at",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;
    return { approvals: data ?? [] };
  });

  app.post("/v1/tenants/:tenantId/approvals/:approvalId/decision", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId, approvalId } = approvalParams.parse(request.params);
    const input = approvalDecisionSchema.parse(request.body);

    const membership = await resolveMembership(user.client, tenantId, user.id);
    assertCanApprove(membership.role);

    const { data: existing, error: readError } = await user.client
      .from("approval_requests")
      .select("id, kind, subject_type, subject_id, status, requested_by_run_id")
      .eq("tenant_id", tenantId)
      .eq("id", approvalId)
      .maybeSingle();

    if (readError) throw readError;
    if (!existing) {
      reply.status(404).send({
        error: { code: "NOT_FOUND", message: `Approval ${approvalId} was not found` },
      });
      return;
    }

    const approval = existing as ApprovalRow;
    const approved = input.decision === "approved";

    const { data, error } = await user.client
      .from("approval_requests")
      .update({
        status: approved ? "approved" : "rejected",
        decided_by: user.id,
        decided_at: new Date().toISOString(),
        reason: input.reason ?? null,
      })
      .eq("tenant_id", tenantId)
      .eq("id", approvalId)
      .select("id, status, decided_at")
      .single();

    if (error) throw error;

    await applyDecision(db, tenantId, approval, approved);

    await recordAudit(db, {
      tenantId,
      actorId: user.id,
      actorType: "user",
      action: `approval.${input.decision}`,
      targetType: "approval_request",
      targetId: approvalId,
      metadata: { reason: input.reason ?? null, subjectType: approval.subject_type },
    });

    runtime.worker?.notify();

    await continuePipeline(db, orchestrator, tenantId, approval);

    return { approval: data };
  });
}

/**
 * Carries a decision through to the thing it is about.
 *
 * A decision on a tool call lets the run continue; a decision on a content
 * item settles the content. Either way the run that asked for the decision is
 * queued again, so the worker picks it up and finishes it.
 *
 * These writes use the service client: an approver is allowed to decide, but
 * the row policies for tool calls and runs do not include that role, and the
 * tenant filter below keeps the write inside the tenant.
 */
async function applyDecision(
  db: SupabaseAdminClient,
  tenantId: string,
  approval: ApprovalRow,
  approved: boolean,
): Promise<void> {
  if (approval.subject_id) {
    if (approval.subject_type === "tool_call") {
      const { error } = await db
        .from("tool_calls")
        .update({ status: approved ? "approved" : "rejected" })
        .eq("id", approval.subject_id)
        .eq("tenant_id", tenantId);

      if (error) throw error;
    }

    if (approval.subject_type === "content_item") {
      const { error } = await db
        .from("content_items")
        .update({ status: approved ? "approved" : "draft", updated_at: new Date().toISOString() })
        .eq("id", approval.subject_id)
        .eq("tenant_id", tenantId);

      if (error) throw error;
    }
  }

  if (approval.requested_by_run_id) {
    const { error } = await db
      .from("agent_runs")
      .update({ status: "queued" })
      .eq("id", approval.requested_by_run_id)
      .eq("tenant_id", tenantId)
      .in("status", ["awaiting_approval", "running", "queued"]);

    if (error) throw error;
  }
}

/**
 * Carries a pipeline on once the last decision is made.
 *
 * A pipeline that stopped for the owner's review keeps its state. When the
 * owner decides on the last thing it was waiting for, the pipeline picks up
 * where it left off instead of starting again.
 */
async function continuePipeline(
  db: SupabaseAdminClient,
  orchestrator: PipelineOrchestrator | null,
  tenantId: string,
  approval: ApprovalRow,
): Promise<void> {
  if (!orchestrator || !approval.requested_by_run_id) return;

  const pipeline = await pipelineWaitingOn(db, tenantId, approval.requested_by_run_id);
  if (!pipeline) return;

  const next = await orchestrator.runAds(
    tenantId,
    pipeline.workspaceId,
    pipeline.input,
    pipeline.state,
  );

  await db
    .from("automation_runs")
    .update({ status: next.status, output: next, updated_at: new Date().toISOString() })
    .eq("id", pipeline.id);
}

/**
 * Reads the pipeline that is waiting for a decision.
 *
 * A pipeline is only continued when the decision belongs to one of its own
 * stages, so a decision on something else never moves a campaign forward.
 */
async function pipelineWaitingOn(
  db: SupabaseAdminClient,
  tenantId: string,
  runId: string,
): Promise<{ id: string; workspaceId: string; state: PipelineState; input: PipelineInput } | null> {
  const { data: candidates } = await db
    .from("automation_runs")
    .select("id, workspace_id, input, output")
    .eq("tenant_id", tenantId)
    .eq("kind", "ads")
    .eq("status", "waiting_for_owner");

  for (const candidate of candidates ?? []) {
    const state = candidate.output as PipelineState | null;
    const stages = state?.stages ?? [];
    if (!stages.some((stage) => stage.runId === runId)) continue;

    const workspaceId = candidate.workspace_id as string | null;
    if (!workspaceId) continue;

    const raw = (candidate.input ?? {}) as {
      objective?: string;
      brief?: string;
      budgetCap?: number;
      channels?: string;
    };

    return {
      id: candidate.id as string,
      workspaceId,
      state: state as PipelineState,
      input: {
        brief: raw.brief ?? "",
        objective: raw.objective ?? "awareness",
        ...(raw.budgetCap !== undefined ? { budgetCap: raw.budgetCap } : {}),
        ...(raw.channels ? { channels: raw.channels } : {}),
      },
    };
  }

  return null;
}
