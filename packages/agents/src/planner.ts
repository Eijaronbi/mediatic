import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { createLlmProvider, type ProviderOverrides } from "./llm/factory.js";
import { parseModelReference, type LlmProvider, type LlmToolDefinition } from "./llm/types.js";
import type { AgentSpec } from "./registry.js";

export interface PlannerRequest {
  agent: AgentSpec;
  systemPrompt: string;
  userPrompt: string;
  /** Tool names the agent may call in this run. */
  allowedTools: string[];
  /**
   * Exact tool definitions handed to the model.
   *
   * When present the model receives the real argument schema for each
   * endpoint instead of a generic object, so its calls are usable without
   * guesswork. When absent the planner falls back to a generic schema.
   */
  toolDefinitions?: LlmToolDefinition[];
  maxTokens?: number;
  temperature?: number;
  /** Model override, for example "openai:gpt-6.2-astra" or "openai-compatible:llama-3.3-70b". */
  model?: string;
  /** Tenant bring-your-own key or endpoint overrides. */
  providerOverrides?: ProviderOverrides;
}

export interface PlannedToolCall {
  tool: string;
  arguments: Record<string, unknown>;
}

export interface PlannerResult {
  text: string;
  toolCalls: PlannedToolCall[];
  usage: { inputTokens: number; outputTokens: number };
  provider: string;
  model: string;
}

/**
 * The planner is the only part of an agent run that talks to a model.
 *
 * Keeping it behind a narrow interface lets a test drive a whole run
 * without a model key and without a network.
 */
export interface PlannerLike {
  plan(request: PlannerRequest): Promise<PlannerResult>;
}

/**
 * Turns a model response into structured tool calls.
 *
 * The planner is intentionally stateless and side-effect free: it proposes
 * calls, the executor decides whether they may run. A model can therefore
 * never reach a provider credential directly.
 */
export class Planner implements PlannerLike {
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
  }

  async plan(request: PlannerRequest): Promise<PlannerResult> {
    const model = request.model ?? request.agent.defaultModel ?? this.config.ai.anthropic.model;
    const provider = createLlmProvider(this.config, model, request.providerOverrides);

    // A model string may carry a vendor prefix such as "deepseek:deepseek-chat".
    // The provider already knows which vendor it is, so it is given the model
    // name on its own rather than the prefixed string.
    const reference = parseModelReference(model);

    const result = await provider.complete({
      model: reference.model,
      messages: [
        { role: "system", content: request.systemPrompt },
        { role: "user", content: request.userPrompt },
      ],
      tools: request.toolDefinitions ?? this.genericToolDefinitions(request.allowedTools),
      maxTokens: request.maxTokens ?? 4096,
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    });

    return {
      text: result.text,
      toolCalls: result.toolCalls.map((call) => ({
        tool: call.tool,
        arguments: call.arguments,
      })),
      usage: result.usage,
      provider: provider.id,
      model,
    };
  }

  /**
   * The fallback schema for a tool whose real arguments are unknown.
   *
   * The shape matches the one the executor expects: a connection id and the
   * tool-specific argument object.
   */
  private genericToolDefinitions(toolNames: string[]): LlmToolDefinition[] {
    return toolNames.map((tool) => ({
      name: tool,
      description: `Invoke the registered integration tool "${tool}".`,
      inputSchema: {
        type: "object",
        properties: {
          connectionId: { type: "string", description: "Optional integration connection id" },
          arguments: { type: "object", description: "Tool specific arguments", additionalProperties: true },
        },
        required: ["arguments"],
      },
    }));
  }
}

export type { LlmProvider, LlmToolDefinition };
export { AppError };
