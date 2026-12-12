import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { approvalDecisionSchema } from "@mediatic/shared";
import { assertCanApprove, resolveMembership } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import { requireUser } from "../lib/auth.js";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AgentRuntime } from "../runtime.js";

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
): void {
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
