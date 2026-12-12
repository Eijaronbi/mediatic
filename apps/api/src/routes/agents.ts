import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AgentRegistry, ToolExecutor } from "@mediatic/agents";
import { registerAgentSchema, runAgentSchema } from "@mediatic/shared";
import { assertCanManageIntegrations, recordAudit, resolveMembership } from "@mediatic/database";
import { newId } from "@mediatic/shared";
import { requireUser } from "../lib/auth.js";
import { agentRunsTotal } from "../lib/metrics.js";
import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AgentSpec } from "@mediatic/agents";
import type { AgentRuntime } from "../runtime.js";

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
    instructions: spec.systemPrompt,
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
  runtime: AgentRuntime,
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
      skills: spec.skills,
      requiresApproval: spec.requiresApproval,
      implementationStatus: spec.implementationStatus,
      systemPrompt: spec.systemPrompt,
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

    if (!input.async) {
      await db
        .from("agent_runs")
        .update({ status: "running", started_at: new Date().toISOString() })
        .eq("id", runId)
        .eq("tenant_id", tenantId);

      const outcome = await runtime.runner.run(runId);

      reply.status(200).send({
        runId,
        status: outcome.status,
        agent: spec.name,
        requestedBy: membership.userId,
        output: outcome.output,
        ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
        ...(outcome.errorMessage ? { errorMessage: outcome.errorMessage } : {}),
      });
      return;
    }

    runtime.worker?.notify();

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

  const promptSchema = z.object({
    systemPrompt: z
      .string()
      .trim()
      .min(40, "The prompt needs at least 40 characters")
      .max(8000, "The prompt cannot be longer than 8000 characters"),
  });

  app.get(
    "/v1/tenants/:tenantId/agents/:agentKey/prompt",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, agentKey } = agentParams.parse(request.params);

      await resolveMembership(user.client, tenantId, user.id);

      const spec = agentRegistry.get(agentKey);
      if (!spec) {
        reply.status(404).send({
          error: { code: "NOT_FOUND", message: `Unknown agent "${agentKey}"` },
        });
        return;
      }

      const workspaceId = await resolveWorkspaceId(db, tenantId);
      let stored: string | null = null;
      let updatedAt: string | null = null;

      if (workspaceId) {
        const { data, error } = await db
          .from("agents")
          .select("instructions, updated_at")
          .eq("tenant_id", tenantId)
          .eq("workspace_id", workspaceId)
          .eq("key", agentKey)
          .maybeSingle();

        if (error) throw error;
        stored = (data?.instructions as string | null) ?? null;
        updatedAt = (data?.updated_at as string | null) ?? null;
      }

      const customised =
        typeof stored === "string" &&
        stored.trim().length > 0 &&
        stored.trim() !== spec.systemPrompt.trim() &&
        stored.trim() !== spec.description.trim();

      return {
        agentKey,
        agentName: spec.name,
        systemPrompt: customised ? (stored as string) : spec.systemPrompt,
        defaultPrompt: spec.systemPrompt,
        source: customised ? "custom" : "default",
        updatedAt: customised ? updatedAt : null,
      };
    },
  );

  app.put(
    "/v1/tenants/:tenantId/agents/:agentKey/prompt",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, agentKey } = agentParams.parse(request.params);
      const input = promptSchema.safeParse(request.body ?? {});

      if (!input.success) {
        reply.status(422).send({
          error: { code: "VALIDATION_FAILED", message: input.error.issues[0]?.message ?? "Invalid prompt" },
        });
        return;
      }

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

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
          error: { code: "VALIDATION_FAILED", message: "This tenant has no workspace to hold the agent" },
        });
        return;
      }

      const agentId = await resolveAgentId(db, tenantId, workspaceId, spec, user.id);
      const { error } = await db
        .from("agents")
        .update({ instructions: input.data.systemPrompt, updated_at: new Date().toISOString() })
        .eq("id", agentId)
        .eq("tenant_id", tenantId);

      if (error) {
        reply.status(422).send({
          error: { code: "VALIDATION_FAILED", message: error.message },
        });
        return;
      }

      await recordAudit(db, {
        tenantId,
        actorId: user.id,
        actorType: "user",
        action: "agent.prompt.updated",
        targetType: "agent",
        targetId: agentId,
        metadata: { agentKey },
      });

      reply.send({
        agentKey,
        systemPrompt: input.data.systemPrompt,
        source: "custom",
        updatedAt: new Date().toISOString(),
      });
    },
  );

  app.post(
    "/v1/tenants/:tenantId/agents/:agentKey/prompt/reset",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, agentKey } = agentParams.parse(request.params);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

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
          error: { code: "VALIDATION_FAILED", message: "This tenant has no workspace to hold the agent" },
        });
        return;
      }

      const agentId = await resolveAgentId(db, tenantId, workspaceId, spec, user.id);
      const { error } = await db
        .from("agents")
        .update({ instructions: spec.systemPrompt, updated_at: new Date().toISOString() })
        .eq("id", agentId)
        .eq("tenant_id", tenantId);

      if (error) {
        reply.status(422).send({
          error: { code: "VALIDATION_FAILED", message: error.message },
        });
        return;
      }

      await recordAudit(db, {
        tenantId,
        actorId: user.id,
        actorType: "user",
        action: "agent.prompt.reset",
        targetType: "agent",
        targetId: agentId,
        metadata: { agentKey },
      });

      reply.send({
        agentKey,
        systemPrompt: spec.systemPrompt,
        source: "default",
        updatedAt: new Date().toISOString(),
      });
    },
  );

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
