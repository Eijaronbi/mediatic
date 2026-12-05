import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { approvalDecisionSchema } from "@mediatic/shared";
import { assertCanApprove, resolveMembership } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import { requireUser } from "../lib/auth.js";
import type { SupabaseAdminClient } from "@mediatic/database";

export function registerApprovalRoutes(app: FastifyInstance, db: SupabaseAdminClient): void {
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

  app.post("/v1/tenants/:tenantId/approvals/:approvalId/decision", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId, approvalId } = approvalParams.parse(request.params);
    const input = approvalDecisionSchema.parse(request.body);

    const membership = await resolveMembership(user.client, tenantId, user.id);
    assertCanApprove(membership.role);

    const { data, error } = await user.client
      .from("approval_requests")
      .update({
        status: input.decision === "approved" ? "approved" : "rejected",
        decided_by: user.id,
        decided_at: new Date().toISOString(),
        reason: input.reason ?? null,
      })
      .eq("tenant_id", tenantId)
      .eq("id", approvalId)
      .select("id, status, decided_at")
      .single();

    if (error) throw error;

    await recordAudit(db, {
      tenantId,
      actorId: user.id,
      actorType: "user",
      action: `approval.${input.decision}`,
      targetType: "approval_request",
      targetId: approvalId,
      metadata: { reason: input.reason ?? null },
    });

    return { approval: data };
  });
}
