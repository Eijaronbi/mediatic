import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AgentRegistry, ToolExecutor } from "@mediatic/agents";
import { registerAgentSchema, runAgentSchema } from "@mediatic/shared";
import { resolveMembership } from "@mediatic/database";
import { newId } from "@mediatic/shared";
import { requireUser } from "../lib/auth.js";
import { agentRunsTotal } from "../lib/metrics.js";
import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AgentSpec } from "@mediatic/agents";

async function resolveWorkspaceId(db: SupabaseAdminClient, tenantId: string): Promise<string | null> {
  const { data, error } = await db
    .from("workspaces")
    .select("id")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data?.id ?? null;
}

async function resolveAgentId(
  db: SupabaseAdminClient,
  tenantId: string,
  workspaceId: string,
  spec: AgentSpec,
  createdBy: string,
): Promise<string> {
  const { data, error } = await db
    .from("agents")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("workspace_id", workspaceId)
    .eq("key", spec.key)
    .maybeSingle();

  if (error) throw error;
  if (data) return data.id as string;

  const agentId = newId();
  const { error: insertError } = await db.from("agents").insert({
    id: agentId,
    tenant_id: tenantId,
    workspace_id: workspaceId,
    key: spec.key,
    name: spec.name,
    kind: spec.kind,
    status: "draft",
    model: spec.defaultModel,
    instructions: spec.description,
    tool_policy: spec.defaultPolicy,
    requires_approval: spec.requiresApproval,
    created_by: createdBy,
  });

  if (insertError) throw insertError;

  return agentId;
}

export function registerAgentRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  const agentRegistry = new AgentRegistry();
  const executor = new ToolExecutor({ config, db });
  const tenantParams = z.object({ tenantId: z.string().uuid() });
  const agentParams = z.object({ tenantId: z.string().uuid(), agentKey: z.string().min(1) });

  app.get("/v1/agents", async () => ({
    agents: agentRegistry.list().map((spec) => ({
      key: spec.key,
      name: spec.name,
      kind: spec.kind,
      description: spec.description,
      defaultModel: spec.defaultModel,
      tools: spec.tools,
      approvalTools: spec.approvalTools,
      requiresApproval: spec.requiresApproval,
      implementationStatus: spec.implementationStatus,
    })),
  }));

  app.post("/v1/tenants/:tenantId/agents", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);
    const input = registerAgentSchema.parse(request.body);

    await resolveMembership(user.client, tenantId, user.id);

    const workspaceId = newId();
    const agentId = newId();

    const { data, error } = await db
      .from("agents")
      .insert({
        id: agentId,
        tenant_id: tenantId,
        workspace_id: workspaceId,
        key: input.key,
        name: input.name,
        kind: input.kind,
        status: "draft",
        model: input.model,
        instructions: input.instructions,
        tool_policy: input.toolPolicy,
        requires_approval: input.requiresApproval,
        created_by: user.id,
      })
      .select("id, key, name, kind, status, model, requires_approval, created_at")
      .single();

    if (error) {
      reply.status(422).send({
        error: { code: "VALIDATION_FAILED", message: error.message },
      });
      return;
    }

    reply.status(201).send({ agent: data });
  });

  app.post("/v1/tenants/:tenantId/agents/:agentKey/runs", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId, agentKey } = agentParams.parse(request.params);
    const input = runAgentSchema.parse(request.body ?? {});

    const membership = await resolveMembership(user.client, tenantId, user.id);
    const spec = agentRegistry.get(agentKey);
    if (!spec) {
      reply.status(404).send({
        error: { code: "NOT_FOUND", message: `Unknown agent "${agentKey}"` },
      });
      return;
    }

    const workspaceId = await resolveWorkspaceId(db, tenantId);
    if (!workspaceId) {
      reply.status(422).send({
        error: { code: "VALIDATION_FAILED", message: "This tenant has no workspace to run the agent in" },
      });
      return;
    }

    const agentId = await resolveAgentId(db, tenantId, workspaceId, spec, user.id);

    const runId = newId();
    const { error } = await db.from("agent_runs").insert({
      id: runId,
      tenant_id: tenantId,
      workspace_id: workspaceId,
      agent_id: agentId,
      status: "queued",
      input: input.input,
    });

    if (error) {
      reply.status(422).send({
        error: { code: "VALIDATION_FAILED", message: error.message },
      });
      return;
    }

    agentRunsTotal.inc({ agent: agentKey, status: "queued" });

    reply.status(202).send({
      runId,
      status: "queued",
      agent: spec.name,
      requestedBy: membership.userId,
    });
  });

  app.get("/v1/tenants/:tenantId/agents/runs/:runId", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);
    const runId = z.string().uuid().parse((request.params as { runId: string }).runId);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("agent_runs")
      .select("id, status, input, output, error_code, error_message, started_at, finished_at, created_at")
      .eq("tenant_id", tenantId)
      .eq("id", runId)
      .maybeSingle();

    if (error) throw error;
    return { run: data ?? null };
  });

  app.get("/v1/tenants/:tenantId/agents/:agentKey/tools", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId, agentKey } = agentParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const spec = agentRegistry.require(agentKey);

    return {
      agent: spec.name,
      tools: executor.allowedToolsFor(agentKey, spec.defaultPolicy),
    };
  });

  app.get("/v1/tenants/:tenantId/tools", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("tool_calls")
      .select("id, run_id, tool_name, provider, status, error_message, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return { toolCalls: data ?? [] };
  });
}
