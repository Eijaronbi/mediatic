export interface AiProviderDefinition {
  id: string;
  displayName: string;
  /** Default OpenAI-compatible base URL. Always overridable by env or tenant. */
  baseUrl: string;
  defaultModel: string;
  /** Some compatible endpoints need extra headers on every request. */
  defaultHeaders?: Record<string, string>;
  /** Providers that require an API key. */
  requiresApiKey: boolean;
}

/**
 * OpenAI-compatible provider catalog.
 *
 * Any provider that exposes the OpenAI chat completions schema works here.
 * The list is a set of sensible defaults, not a whitelist: an unknown
 * provider id is still accepted as long as a base URL and key are supplied.
 */
export const OPENAI_COMPATIBLE_CATALOG: AiProviderDefinition[] = [
  {
    id: "openai",
    displayName: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-6.2-astra",
    requiresApiKey: true,
  },
  {
    id: "anthropic",
    displayName: "Anthropic (native API)",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-5-5",
    requiresApiKey: true,
  },
  {
    id: "deepseek",
    displayName: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    requiresApiKey: true,
  },
  {
    id: "minimax",
    displayName: "MiniMax",
    baseUrl: "https://api.minimax.io/v1",
    defaultModel: "MiniMax-M2",
    requiresApiKey: true,
  },
  {
    id: "groq",
    displayName: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    requiresApiKey: true,
  },
  {
    id: "openrouter",
    displayName: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-6.2-astra",
    requiresApiKey: true,
  },
  {
    id: "together",
    displayName: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    requiresApiKey: true,
  },
  {
    id: "fireworks",
    displayName: "Fireworks AI",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    defaultModel: "accounts/fireworks/models/llama-v3p3-70b-instruct",
    requiresApiKey: true,
  },
  {
    id: "mistral",
    displayName: "Mistral AI",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-large-latest",
    requiresApiKey: true,
  },
  {
    id: "xai",
    displayName: "xAI Grok",
    baseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-4",
    requiresApiKey: true,
  },
  {
    id: "moonshot",
    displayName: "Moonshot AI (Kimi)",
    baseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-32k",
    requiresApiKey: true,
  },
  {
    id: "siliconflow",
    displayName: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "deepseek-ai/DeepSeek-V3",
    requiresApiKey: true,
  },
  {
    id: "dashscope",
    displayName: "Alibaba DashScope (Qwen)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-max",
    requiresApiKey: true,
  },
  {
    id: "ollama",
    displayName: "Ollama (local)",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.3",
    requiresApiKey: false,
  },
  {
    id: "vllm",
    displayName: "vLLM (local / self-hosted)",
    baseUrl: "http://localhost:8000/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct",
    requiresApiKey: false,
  },
];

export function findCatalogEntry(providerId: string): AiProviderDefinition | undefined {
  return OPENAI_COMPATIBLE_CATALOG.find((entry) => entry.id === providerId.toLowerCase());
}
