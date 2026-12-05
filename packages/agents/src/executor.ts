import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import {
  CredentialStore,
  IntegrationRegistry,
  type IntegrationContext,
} from "@mediatic/integrations";
import {
  AppError,
  newId,
  toAppError,
  type ToolCall,
  type ToolPolicy,
} from "@mediatic/shared";
import { AgentRegistry, type AgentSpec } from "./registry.js";
import {
  assertApprovalSatisfied,
  assertToolAllowed,
  evaluateGuardrails,
  extractRequestedSpend,
} from "./guards.js";

export interface ToolInvocation {
  /** Tool name, optionally provider qualified as "provider.tool". */
  tool: string;
  arguments: Record<string, unknown>;
  /** Optional connection override; otherwise the tenant's default is used. */
  connectionId?: string;
  /** Set when a human has already approved this invocation. */
  approved?: boolean;
}

export interface ExecuteToolsOptions {
  tenantId: string;
  workspaceId: string;
  agentKey: string;
  runId?: string;
  policy: ToolPolicy;
  invocations: ToolInvocation[];
  actionsToday?: number;
  spendToday?: number;
  requestId?: string;
}

export interface ToolExecutionResult {
  tool: string;
  provider: string;
  tier: string;
  status: "executed" | "failed" | "rejected";
  output?: unknown;
  error?: { code: string; message: string };
}

export interface ToolExecutorOptions {
  config: AppConfig;
  db: SupabaseAdminClient;
  registry?: IntegrationRegistry;
  agentRegistry?: AgentRegistry;
  credentialStore?: CredentialStore;
}

/**
 * Executes tool calls against external platforms.
 *
 * This class is the boundary between agents and the outside world. Agents
 * supply tool names and arguments; the executor resolves the adapter,
 * resolves tenant-scoped credentials, applies policy and guardrails, and
 * records the result. Agents never see a credential.
 */
export class ToolExecutor {
  private readonly db: SupabaseAdminClient;
  private readonly registry: IntegrationRegistry;
  private readonly agentRegistry: AgentRegistry;
  private readonly credentials: CredentialStore;

  constructor(options: ToolExecutorOptions) {
    this.db = options.db;
    this.registry = options.registry ?? new IntegrationRegistry(options.config);
    this.agentRegistry = options.agentRegistry ?? new AgentRegistry();
    this.credentials = options.credentialStore ?? new CredentialStore(options.db, options.config);
  }

  async executeTools(options: ExecuteToolsOptions): Promise<ToolExecutionResult[]> {
    const results: ToolExecutionResult[] = [];

    for (const invocation of options.invocations) {
      const started = Date.now();

      try {
        const resolved = this.registry.resolveTool(invocation.tool);
        const toolName = resolved.tool;

        assertToolAllowed(toolName, options.policy);
        evaluateGuardrails(toolName, {
          tenantId: options.tenantId,
          agentKey: options.agentKey,
          policy: options.policy,
          actionsToday: options.actionsToday ?? 0,
          spendToday: options.spendToday ?? 0,
          requestedSpend: extractRequestedSpend(invocation.arguments),
        });
        assertApprovalSatisfied(toolName, options.policy, invocation.approved === true);

        const connection = await this.credentials.resolve(
          options.tenantId,
          resolved.adapter.provider,
          invocation.connectionId,
        );

        const context: IntegrationContext = {
          tenantId: options.tenantId,
          workspaceId: options.workspaceId,
          connectionId: connection.connectionId,
          externalAccountId: connection.externalAccountId,
          credentials: connection.credentials,
        };

        const output = await resolved.adapter.execute(toolName, context, invocation.arguments);
        const call = await this.recordToolCall({
          ...options,
          toolName: resolved.adapter.provider === toolName ? toolName : `${resolved.adapter.provider}.${toolName}`,
          provider: resolved.adapter.provider,
          arguments: invocation.arguments,
          status: "executed",
          result: output,
        });

        results.push({
          tool: call.tool_name,
          provider: resolved.adapter.provider,
          tier: resolved.tier,
          status: "executed",
          output,
        });
      } catch (error) {
        const appError = toAppError(error);
        const provider = this.providerFor(invocation.tool);

        if (options.runId) {
          await this.recordToolCall({
            ...options,
            toolName: invocation.tool,
            provider,
            arguments: invocation.arguments,
            status: appError.code === "APPROVAL_REQUIRED" ? "proposed" : "failed",
            result: null,
            errorMessage: appError.message,
          });
        }

        results.push({
          tool: invocation.tool,
          provider,
          tier: "unknown",
          status: appError.code === "APPROVAL_REQUIRED" ? "rejected" : "failed",
          error: { code: appError.code, message: appError.message },
        });
      }

      await recordAudit(this.db, {
        tenantId: options.tenantId,
        actorId: null,
        actorType: "agent",
        action: "tool.execute",
        targetType: "integration_connection",
        requestId: options.requestId ?? null,
        metadata: { tool: invocation.tool, durationMs: Date.now() - started },
      });
    }

    return results;
  }

  private providerFor(tool: string): string {
    const separator = tool.indexOf(".");
    if (separator > 0) return tool.slice(0, separator);
    try {
      return this.registry.resolveTool(tool).adapter.provider;
    } catch {
      return "unknown";
    }
  }

  private async recordToolCall(params: {
    tenantId: string;
    workspaceId: string;
    agentKey: string;
    runId?: string;
    toolName: string;
    provider: string;
    arguments: Record<string, unknown>;
    status: ToolCall["status"];
    result: unknown;
    errorMessage?: string;
  }): Promise<{ id: string; tool_name: string }> {
    const id = newId();

    if (!params.runId) {
      return { id, tool_name: params.toolName };
    }

    const { error } = await this.db.from("tool_calls").insert({
      id,
      run_id: params.runId,
      tenant_id: params.tenantId,
      tool_name: params.toolName,
      provider: params.provider,
      arguments: params.arguments,
      status: params.status,
      result: params.result ?? null,
      error_message: params.errorMessage ?? null,
    });

    if (error) {
      throw new AppError("INTERNAL_ERROR", "Failed to record tool call", { cause: error });
    }

    return { id, tool_name: params.toolName };
  }

  /** Tools a registered agent is permitted to request, derived from its policy. */
  allowedToolsFor(agentKey: string, policy: ToolPolicy): string[] {
    return this.allowedTools(this.agentRegistry.require(agentKey), policy);
  }

  /** Tools an agent is permitted to request, derived from its policy. */
  allowedTools(spec: AgentSpec, policy: ToolPolicy): string[] {
    return spec.tools.filter((tool) => {
      if (policy.deny.includes(tool)) return false;
      if (policy.allow.length > 0) return policy.allow.includes(tool) || policy.allow.includes("*");
      return true;
    });
  }
}
