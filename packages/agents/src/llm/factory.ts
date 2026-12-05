import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { AnthropicProvider } from "./anthropicProvider.js";
import { findCatalogEntry } from "./catalog.js";
import { GoogleProvider } from "./googleProvider.js";
import { OpenAiCompatibleProvider } from "./openaiProvider.js";
import { parseModelReference, type LlmProvider, type ModelReference } from "./types.js";

export interface ProviderOverrides {
  anthropic?: { apiKey?: string };
  openai?: { apiKey?: string; baseUrl?: string };
  openaiCompatible?: { apiKey?: string; baseUrl?: string };
  google?: { apiKey?: string; baseUrl?: string };
  /** Arbitrary OpenAI-compatible vendors, keyed by provider id. */
  [providerId: string]: { apiKey?: string; baseUrl?: string; model?: string; headers?: Record<string, string> } | undefined;
}

/**
 * Builds the model provider for a model string.
 *
 * Model strings may be prefixed to pin a vendor:
 *   anthropic:claude-sonnet-5-5
 *   openai:gpt-6.2-astra
 *   deepseek:deepseek-chat
 *   minimax:MiniMax-M2
 *   openrouter:openai/gpt-6.2-astra
 *   ollama:llama3.3
 *
 * Tenant bring-your-own keys are supported through overrides, so a tenant
 * can point the platform at their own gateway without a code change.
 */
export function createLlmProvider(
  config: AppConfig,
  model: string,
  overrides: ProviderOverrides = {},
): LlmProvider {
  const reference = parseModelReference(model);

  switch (reference.provider) {
    case "anthropic": {
      const apiKey = overrides.anthropic?.apiKey ?? config.ai.anthropic.apiKey;
      if (!apiKey) {
        throw new AppError("CONFIGURATION_ERROR", "Anthropic API key is not configured");
      }
      return new AnthropicProvider({
        ...config,
        ai: { ...config.ai, anthropic: { ...config.ai.anthropic, apiKey } },
      });
    }

    case "google": {
      const apiKey = overrides.google?.apiKey ?? config.ai.google.apiKey;
      if (!apiKey) {
        throw new AppError("CONFIGURATION_ERROR", "Google AI API key is not configured");
      }
      return new GoogleProvider({
        ...config,
        ai: {
          ...config.ai,
          google: {
            ...config.ai.google,
            apiKey,
            baseUrl: overrides.google?.baseUrl ?? config.ai.google.baseUrl,
          },
        },
      });
    }

    case "openai":
      return createOpenAiFamily(config, reference, overrides, "openai");

    case "openai-compatible":
      return createOpenAiFamily(config, reference, overrides, "openai-compatible");

    default: {
      const fallback: ModelReference = reference;
      throw new AppError("CONFIGURATION_ERROR", `Unsupported model provider for ${fallback.model}`);
    }
  }
}

/**
 * Resolves any OpenAI-compatible vendor.
 *
 * Resolution order for base URL and key:
 *   1. tenant override
 *   2. AI_PROVIDER_<ID>_* environment configuration
 *   3. catalog default base URL plus the matching platform key
 */
function createOpenAiFamily(
  config: AppConfig,
  reference: ModelReference,
  overrides: ProviderOverrides,
  variant: "openai" | "openai-compatible",
): LlmProvider {
  const providerId = resolveProviderId(reference, variant);
  const override = overrides[providerId];
  const configured = config.ai.providers[providerId];
  const catalogEntry = findCatalogEntry(providerId);

  const apiKey = override?.apiKey ?? configured?.apiKey ?? config.ai.openai.apiKey;
  const baseUrl = override?.baseUrl ?? configured?.baseUrl ?? catalogEntry?.baseUrl ?? config.ai.openai.baseUrl;
  const model = override?.model ?? configured?.model ?? catalogEntry?.defaultModel ?? reference.model;
  const headers = { ...(catalogEntry?.defaultHeaders ?? {}), ...(configured?.headers ?? {}), ...(override?.headers ?? {}) };

  if (!apiKey && catalogEntry?.requiresApiKey !== false) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      `No API key configured for model provider "${providerId}". Set AI_PROVIDER_${providerId.toUpperCase()}_API_KEY or attach a tenant key.`,
    );
  }

  return new OpenAiCompatibleProvider(config, variant, {
    apiKey,
    baseUrl,
    model,
    headers,
  });
}

/**
 * Works out which configured vendor a model string refers to.
 * "deepseek:deepseek-chat" and "minimax:MiniMax-M2" resolve by prefix;
 * a bare OpenAI-compatible model falls back to the generic variant.
 */
function resolveProviderId(reference: ModelReference, variant: "openai" | "openai-compatible"): string {
  if (variant === "openai") return "openai";
  if (reference.providerId && reference.providerId !== "openai-compatible") {
    return reference.providerId;
  }
  return inferProviderFromModel(reference.model) ?? "openai-compatible";
}

function inferProviderFromModel(model: string): string | undefined {
  const lower = model.toLowerCase();
  if (lower.startsWith("deepseek")) return "deepseek";
  if (lower.startsWith("minimax")) return "minimax";
  if (lower.startsWith("llama") || lower.startsWith("qwen") || lower.startsWith("mistral")) return undefined;
  if (lower.startsWith("grok")) return "xai";
  if (lower.startsWith("kimi") || lower.startsWith("moonshot")) return "moonshot";
  if (lower.includes("/") && lower.includes("openrouter")) return "openrouter";
  return undefined;
}
