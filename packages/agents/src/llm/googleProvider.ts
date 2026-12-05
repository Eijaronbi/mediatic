import type { AppConfig } from "@mediatic/config";
import type {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmProvider,
} from "./types.js";

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; functionCall?: { name?: string; args?: Record<string, unknown> } }> };
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

/**
 * Google Gemini via the generative language API.
 *
 * Tool calling is exposed through functionCall parts on the Gemini wire
 * format, and is translated into the shared LlmToolCall shape.
 */
export class GoogleProvider implements LlmProvider {
  readonly id = "google" as const;
  readonly displayName = "Google Gemini";

  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(config: AppConfig) {
    this.apiKey = config.ai.google.apiKey;
    this.baseUrl = config.ai.google.baseUrl.replace(/\/+$/, "");
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const system = request.messages.find((message) => message.role === "system")?.content;
    const contents = request.messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));

    const tools = request.tools?.map((tool) => ({
      functionDeclarations: [
        {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
        },
      ],
    }));

    const response = await fetch(
      `${this.baseUrl}/models/${encodeURIComponent(request.model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          contents,
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          ...(tools ? { tools } : {}),
          generationConfig: {
            maxOutputTokens: request.maxTokens ?? 4096,
            ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
          },
        }),
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Gemini request failed (${response.status}): ${detail.slice(0, 300)}`);
    }

    const payload = (await response.json()) as GeminiResponse;
    let text = "";
    const toolCalls = [];

    for (const candidate of payload.candidates ?? []) {
      for (const part of candidate.content?.parts ?? []) {
        if (part.text) text += part.text;
        if (part.functionCall?.name) {
          toolCalls.push({
            id: `call_${toolCalls.length}`,
            tool: part.functionCall.name,
            arguments: part.functionCall.args ?? {},
          });
        }
      }
    }

    return {
      text: text.trim(),
      toolCalls,
      usage: {
        inputTokens: payload.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: payload.usageMetadata?.candidatesTokenCount ?? 0,
      },
      raw: payload,
    };
  }
}
