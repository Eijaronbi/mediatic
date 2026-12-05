import type { AppConfig } from "@mediatic/config";
import type {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmProvider,
} from "./types.js";

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/**
 * Works with the OpenAI chat completions API and any endpoint that
 * implements it: OpenAI, OpenRouter, Together, Groq, DeepSeek, Mistral,
 * vLLM, Ollama's compatible route, and others.
 *
 * Only baseUrl, apiKey and model differ between deployments, so tenants can
 * bring their own compatible endpoint.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly id: "openai" | "openai-compatible";
  readonly displayName: string;

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly defaultModel: string | undefined;

  constructor(
    config: AppConfig,
    variant: "openai" | "openai-compatible" = "openai-compatible",
    overrides: { apiKey?: string; baseUrl?: string; model?: string; headers?: Record<string, string> } = {},
  ) {
    this.id = variant;
    this.displayName = variant === "openai" ? "OpenAI" : "OpenAI-compatible endpoint";
    this.apiKey = overrides.apiKey ?? config.ai.openai.apiKey;
    this.baseUrl = (overrides.baseUrl ?? config.ai.openai.baseUrl).replace(/\/+$/, "");
    this.headers = overrides.headers ?? {};
    this.defaultModel = overrides.model;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.baseUrl);
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        ...this.headers,
      },
      body: JSON.stringify({
        model: request.model || this.defaultModel,
        messages: request.messages,
        max_tokens: request.maxTokens ?? 4096,
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        ...(request.tools?.length
          ? {
              tools: request.tools.map((tool) => ({
                type: "function",
                function: {
                  name: tool.name,
                  description: tool.description,
                  parameters: tool.inputSchema,
                },
              })),
              tool_choice: "auto",
            }
          : {}),
        ...(request.providerOptions ?? {}),
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`OpenAI-compatible request failed (${response.status}): ${detail.slice(0, 300)}`);
    }

    const payload = (await response.json()) as OpenAiChatResponse;
    const message = payload.choices?.[0]?.message;
    const toolCalls = (message?.tool_calls ?? []).map((call, index) => ({
      id: call.id ?? `call_${index}`,
      tool: call.function?.name ?? "",
      arguments: parseArguments(call.function?.arguments),
    }));

    return {
      text: (message?.content ?? "").trim(),
      toolCalls,
      usage: {
        inputTokens: payload.usage?.prompt_tokens ?? 0,
        outputTokens: payload.usage?.completion_tokens ?? 0,
      },
      raw: payload,
    };
  }
}

function parseArguments(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
