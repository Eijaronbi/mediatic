import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { recordAudit } from "@mediatic/database";
import {
  CredentialStore,
  IntegrationRegistry,
  type IntegrationContext,
} from "@mediatic/integrations";
import type { AdapterEndpoint } from "@mediatic/integrations";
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
  /**
   * The abstract tool name policy is evaluated against.
   *
   * A provider endpoint has its own name ("publish_instagram_media") while
   * the policy talks about capabilities ("publish_media"). The policy is
   * written in capability terms, so the runner passes that name here.
   */
  policyTool?: string;
  /**
   * An existing tool call row to update instead of inserting a new one.
   *
   * A call that waited for approval already has a row; when the approval
   * arrives the same row is completed rather than duplicated.
   */
  toolCallId?: string;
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
  /** The tool call row this result was recorded against. */
  toolCallId?: string;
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
  private readonly config: AppConfig;
  private readonly db: SupabaseAdminClient;
  private readonly registry: IntegrationRegistry;
  private readonly agentRegistry: AgentRegistry;
  private readonly credentials: CredentialStore;

  constructor(options: ToolExecutorOptions) {
    this.config = options.config;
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
        const policyName = invocation.policyTool ?? toolName;

        assertToolAllowed(policyName, options.policy);
        evaluateGuardrails(policyName, {
          tenantId: options.tenantId,
          agentKey: options.agentKey,
          policy: options.policy,
          actionsToday: options.actionsToday ?? 0,
          spendToday: options.spendToday ?? 0,
          requestedSpend: extractRequestedSpend(invocation.arguments),
        });
        assertApprovalSatisfied(policyName, options.policy, invocation.approved === true);

        // The endpoint may demand approval on its own, independent of the
        // tenant policy. Checking here means no path reaches a provider
        // with an unapproved write.
        const endpoint = this.registry.resolveEndpoint(invocation.tool);
        if (endpoint?.endpoint.requiresApproval && invocation.approved !== true) {
          throw new AppError("APPROVAL_REQUIRED", `Approval required before ${invocation.tool}`);
        }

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

        const args = withAccountDefaults(endpoint?.endpoint, invocation.arguments, context, this.config);
        const output = await resolved.adapter.execute(toolName, context, args);
        const call = await this.recordToolCall({
          ...options,
          toolName: resolved.adapter.provider === toolName ? toolName : `${resolved.adapter.provider}.${toolName}`,
          provider: resolved.adapter.provider,
          arguments: args,
          status: "executed",
          result: output,
          toolCallId: invocation.toolCallId,
        });

        results.push({
          tool: call.tool_name,
          provider: resolved.adapter.provider,
          tier: resolved.tier,
          status: "executed",
          output,
          toolCallId: call.id,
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
            toolCallId: invocation.toolCallId,
          });
        }

        results.push({
          tool: invocation.tool,
          provider,
          tier: "unknown",
          status: appError.code === "APPROVAL_REQUIRED" ? "rejected" : "failed",
          error: { code: appError.code, message: appError.message },
          toolCallId: invocation.toolCallId,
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
    toolCallId?: string;
  }): Promise<{ id: string; tool_name: string }> {
    const id = params.toolCallId ?? newId();

    if (!params.runId) {
      return { id, tool_name: params.toolName };
    }

    if (params.toolCallId) {
      const { error } = await this.db
        .from("tool_calls")
        .update({
          status: params.status,
          result: params.result ?? null,
          error_message: params.errorMessage ?? null,
        })
        .eq("id", params.toolCallId)
        .eq("run_id", params.runId);

      if (error) {
        throw new AppError("INTERNAL_ERROR", "Failed to record tool call", { cause: error });
      }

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

/**
 * Fills the account identifiers a model cannot know.
 *
 * A platform endpoint often needs the account it acts on: the ad account, the
 * customer, the page. The model has no way to guess those, and the tenant
 * already told us which account they connected, so the value is taken from
 * the connection instead of being invented.
 */
function withAccountDefaults(
  endpoint: AdapterEndpoint | undefined,
  args: Record<string, unknown>,
  context: IntegrationContext,
  config: AppConfig,
): Record<string, unknown> {
  if (!endpoint?.path) return args;

  const placeholders = [...endpoint.path.matchAll(/\{([a-zA-Z0-9_]+)\}/g)]
    .map((match) => match[1])
    .filter((name): name is string => Boolean(name));

  const resolved: Record<string, unknown> = { ...args };

  for (const name of placeholders) {
    const current = resolved[name];
    if (current !== undefined && current !== null && current !== "") continue;

    const value = accountValueFor(name, context, config);
    if (value) resolved[name] = value;
  }

  return resolved;
}

function accountValueFor(
  name: string,
  context: IntegrationContext,
  config: AppConfig,
): string | undefined {
  switch (name) {
    case "customerId":
    case "adAccountId":
    case "phoneNumberId":
    case "pageId":
    case "igUserId":
    case "igBusinessAccountId":
      return context.externalAccountId || undefined;
    case "organizationId": {
      const metadata = context.credentials.metadata ?? {};
      const fromMetadata = metadata.organizationId;
      if (typeof fromMetadata === "string" && fromMetadata.length > 0) return fromMetadata;
      return config.providers.linkedin.organizationId || undefined;
    }
    default:
      return undefined;
  }
}
