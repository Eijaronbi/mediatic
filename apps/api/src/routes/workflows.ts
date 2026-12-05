import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { N8nClient, WORKFLOW_DEFINITIONS, workflowByKey } from "@mediatic/workflows";
import { resolveMembership } from "@mediatic/database";
import { requireUser } from "../lib/auth.js";
import type { AppConfig } from "@mediatic/config";

export function registerWorkflowRoutes(app: FastifyInstance, config: AppConfig): void {
  const n8n = new N8nClient(config);
  const workflowParams = z.object({ tenantId: z.string().uuid(), workflowKey: z.string().min(1) });

  app.get("/v1/workflows", async () => ({ workflows: WORKFLOW_DEFINITIONS }));

  app.post("/v1/tenants/:tenantId/workflows/:workflowKey/trigger", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId, workflowKey } = workflowParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const workflow = workflowByKey(workflowKey);
    if (!workflow) {
      return { error: { code: "NOT_FOUND", message: `Unknown workflow "${workflowKey}"` } };
    }

    if (!n8n.isConfigured()) {
      return { error: { code: "CONFIGURATION_ERROR", message: "n8n is not configured" } };
    }

    const result = await n8n.triggerWebhook(workflow.webhookPath, {
      tenantId,
      workspaceId: (request.body as { workspaceId?: string } | undefined)?.workspaceId,
      triggeredBy: user.id,
      triggeredAt: new Date().toISOString(),
    });

    return { workflow: workflow.key, result };
  });
}
