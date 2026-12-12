import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { findCatalogEntry } from "./llm/catalog.js";
import { parseModelReference, type LlmProviderId, type ModelReference } from "./llm/types.js";

export interface ResolvedModel {
  /** The model string, as handed to the provider factory. */
  model: string;
  /** The provider family the model belongs to. */
  provider: LlmProviderId;
  /** Vendor hint, for example "deepseek". */
  providerId?: string;
}

/**
 * Chooses a model the deployment can actually run.
 *
 * The agent's own model wins when its provider has a key. Otherwise the
 * deployment falls back to any configured backend, so a tenant without an
 * Anthropic key still gets a working agent instead of a run that fails with a
 * configuration error.
 */
export function resolveRunnableModel(config: AppConfig, preferred?: string): ResolvedModel {
  const candidates: string[] = [];

  if (preferred && preferred.trim().length > 0) candidates.push(preferred.trim());

  if (config.ai.anthropic.apiKey) candidates.push(config.ai.anthropic.model);
  if (config.ai.openai.apiKey) candidates.push(config.ai.openai.model);
  if (config.ai.google.apiKey) candidates.push(config.ai.google.model);

  for (const [id, provider] of Object.entries(config.ai.providers)) {
    if (!provider.apiKey) continue;
    const model = provider.model ?? findCatalogEntry(id)?.defaultModel;
    if (model) candidates.push(`${id}:${model}`);
  }

  for (const candidate of candidates) {
    const reference = parseModelReference(candidate);
    if (!isConfigured(config, reference)) continue;
    return {
      model: candidate,
      provider: reference.provider,
      ...(reference.providerId ? { providerId: reference.providerId } : {}),
    };
  }

  throw new AppError(
    "CONFIGURATION_ERROR",
    "No model provider is configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_AI_API_KEY or AI_PROVIDER_<ID>_API_KEY.",
  );
}

/** True when the deployment holds the key this model reference needs. */
export function isConfigured(config: AppConfig, reference: ModelReference): boolean {
  switch (reference.provider) {
    case "anthropic":
      return Boolean(config.ai.anthropic.apiKey);
    case "google":
      return Boolean(config.ai.google.apiKey);
    case "openai":
      return Boolean(config.ai.openai.apiKey || config.ai.providers.openai?.apiKey);
    case "openai-compatible": {
      const providerId = reference.providerId;
      if (providerId && providerId !== "openai-compatible") {
        return Boolean(config.ai.providers[providerId]?.apiKey);
      }
      return Boolean(config.ai.openai.apiKey);
    }
    default:
      return false;
  }
}
