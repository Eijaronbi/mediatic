import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { createLlmProvider, type ProviderOverrides } from "./llm/factory.js";
import type { LlmProvider } from "./llm/types.js";
import type { AgentSpec } from "./registry.js";

export interface PlannerRequest {
  agent: AgentSpec;
  systemPrompt: string;
  userPrompt: string;
  /** Tool names the agent may call in this run. */
  allowedTools: string[];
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
 * Turns a model response into structured tool calls.
 *
 * The planner is intentionally stateless and side-effect free: it proposes
 * calls, the executor decides whether they may run. A model can therefore
 * never reach a provider credential directly.
 */
export class Planner {
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
  }

  async plan(request: PlannerRequest): Promise<PlannerResult> {
    const model = request.model ?? request.agent.defaultModel ?? this.config.ai.anthropic.model;
    const provider = createLlmProvider(this.config, model, request.providerOverrides);

    const result = await provider.complete({
      model,
      messages: [
        { role: "system", content: request.systemPrompt },
        { role: "user", content: request.userPrompt },
      ],
      tools: request.allowedTools.map((tool) => ({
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
      })),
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
}

export type { LlmProvider };
export { AppError };
