export type LlmProviderId = "anthropic" | "openai" | "openai-compatible" | "google";

export interface LlmToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface LlmToolCall {
  id: string;
  tool: string;
  arguments: Record<string, unknown>;
}

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmCompletionRequest {
  model: string;
  messages: LlmMessage[];
  tools?: LlmToolDefinition[];
  maxTokens?: number;
  temperature?: number;
  /** Provider specific passthrough, for example OpenAI `reasoning_effort`. */
  providerOptions?: Record<string, unknown>;
}

export interface LlmCompletionResult {
  text: string;
  toolCalls: LlmToolCall[];
  usage: { inputTokens: number; outputTokens: number };
  raw: unknown;
}

/**
 * Every model backend implements this interface, so agents are not coupled to
 * a single vendor. Adding an OpenAI-compatible endpoint is configuration,
 * not code.
 */
export interface LlmProvider {
  readonly id: LlmProviderId;
  readonly displayName: string;
  isConfigured(): boolean;
  complete(request: LlmCompletionRequest): Promise<LlmCompletionResult>;
}

export interface ModelReference {
  provider: LlmProviderId;
  model: string;
  /**
   * Vendor hint taken from the model string prefix, for example
   * "deepseek" or "minimax" in "minimax:MiniMax-M2".
   */
  providerId?: string;
}

/**
 * Model strings may be prefixed to pin a vendor, for example
 * "openai:gpt-6.2-astra", "deepseek:deepseek-chat" or "minimax:MiniMax-M2".
 * Unprefixed names are inferred from known model families.
 */
export function parseModelReference(model: string): ModelReference {
  const separator = model.indexOf(":");
  if (separator > 0) {
    const prefix = model.slice(0, separator).toLowerCase();
    const remainder = model.slice(separator + 1);
    if (prefix === "anthropic" || prefix === "claude") {
      return { provider: "anthropic", model: remainder };
    }
    if (prefix === "google" || prefix === "gemini") {
      return { provider: "google", model: remainder };
    }
    if (prefix === "openai") {
      return { provider: "openai", model: remainder };
    }
    if (prefix === "openai-compatible" || prefix === "compat") {
      return { provider: "openai-compatible", model: remainder, providerId: "openai-compatible" };
    }
    return { provider: "openai-compatible", model: remainder, providerId: prefix };
  }

  const lower = model.toLowerCase();
  if (lower.startsWith("claude")) return { provider: "anthropic", model };
  if (lower.startsWith("gemini")) return { provider: "google", model };
  if (lower.startsWith("gpt-") || lower.startsWith("o1") || lower.startsWith("o3") || lower.startsWith("o4")) {
    return { provider: "openai", model };
  }
  return { provider: "openai-compatible", model };
}
