import Anthropic from "@anthropic-ai/sdk";
import type { AppConfig } from "@mediatic/config";
import type {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmMessage,
  LlmProvider,
  LlmToolDefinition,
} from "./types.js";

export class AnthropicProvider implements LlmProvider {
  readonly id = "anthropic" as const;
  readonly displayName = "Anthropic";
  private readonly client: Anthropic;

  constructor(private readonly config: AppConfig) {
    this.client = new Anthropic({ apiKey: config.ai.anthropic.apiKey });
  }

  isConfigured(): boolean {
    return Boolean(this.config.ai.anthropic.apiKey);
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const system = request.messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");

    const messages = request.messages
      .filter((message): message is LlmMessage & { role: "user" | "assistant" } => message.role !== "system")
      .map((message) => ({ role: message.role, content: message.content }));

    const response = await this.client.messages.create({
      model: request.model,
      max_tokens: request.maxTokens ?? 4096,
      ...(system ? { system } : {}),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      ...(request.tools?.length
        ? {
            tools: request.tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
            })),
          }
        : {}),
      messages,
    });

    let text = "";
    const toolCalls = [];

    for (const block of response.content) {
      if (block.type === "text") {
        text += block.text;
      } else if (block.type === "tool_use") {
        toolCalls.push({
          id: block.id,
          tool: block.name,
          arguments: block.input as Record<string, unknown>,
        });
      }
    }

    return {
      text: text.trim(),
      toolCalls,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
      raw: response,
    };
  }
}

export type { LlmToolDefinition };
