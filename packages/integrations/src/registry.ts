import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { DirectPlatformAdapter } from "./direct/adapter.js";
import { DIRECT_PLATFORM_DESCRIPTORS } from "./direct/platforms.js";
import { AyrshareAdapter } from "./providers/ayrshare.js";
import { NangoAdapter } from "./providers/nango.js";
import { UploadPostAdapter } from "./providers/uploadPost.js";
import { oauthDescriptorForProvider, requiredEnvFor } from "./oauth.js";
import type { CapabilityDeclaration, IntegrationAdapter, ProviderCredentials } from "./types.js";
import type { AdapterEndpoint } from "./types.js";

export type AdapterTier = "direct" | "aggregator" | "fallback";

export interface RegisteredAdapter {
  adapter: IntegrationAdapter;
  tier: AdapterTier;
  /** Lower number wins when several adapters offer the same capability. */
  priority: number;
}

/** One endpoint, bound to the provider that serves it. */
export interface QualifiedEndpoint {
  /** Provider-qualified name, for example "meta.publish_post". */
  qualifiedName: string;
  provider: string;
  tier: AdapterTier;
  endpoint: AdapterEndpoint;
}

/**
 * Tool resolution order.
 *
 * 1. direct   — the platform's own API. Primary path, full feature set.
 * 2. aggregator — a unified provider (Ayrshare, Upload-Post) that speaks to
 *                several platforms on our behalf.
 * 3. fallback — infrastructure providers (Nango) used for OAuth custody or
 *                proxying when a direct credential is not available.
 */
export const TIER_PRIORITY: Record<AdapterTier, number> = {
  direct: 10,
  aggregator: 20,
  fallback: 30,
};

export class IntegrationRegistry {
  private readonly adapters: RegisteredAdapter[] = [];
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
    for (const descriptor of DIRECT_PLATFORM_DESCRIPTORS) {
      this.register(new DirectPlatformAdapter(descriptor, config), "direct");
    }
    this.register(new AyrshareAdapter(), "aggregator");
    this.register(new UploadPostAdapter(), "aggregator");
    this.register(new NangoAdapter(), "fallback");
  }

  register(adapter: IntegrationAdapter, tier: AdapterTier): void {
    this.adapters.push({ adapter, tier, priority: TIER_PRIORITY[tier] });
  }

  all(): RegisteredAdapter[] {
    return [...this.adapters].sort((left, right) => left.priority - right.priority);
  }

  byProvider(provider: string): RegisteredAdapter | undefined {
    return this.adapters.find((entry) => entry.adapter.provider === provider);
  }

  /**
   * Resolves the ordered list of adapters that can serve a capability on a
   * platform. Direct platform adapters always sort first.
   */
  resolveForCapability(
    platform: string,
    kind: CapabilityDeclaration["kind"],
  ): RegisteredAdapter[] {
    return this.all().filter((entry) =>
      entry.adapter.capabilities.some(
        (capability) => capability.kind === kind && capability.platforms.includes(platform as never),
      ),
    );
  }

  /**
   * Every endpoint the registry can serve, qualified by provider.
   *
   * The agent layer uses this to give a model an exact list of callable tools
   * with accurate argument schemas. A provider that serves the same endpoint
   * name as another still yields two distinct qualified names, so a tenant
   * with two accounts never has to guess which one a call reaches.
   */
  endpoints(): QualifiedEndpoint[] {
    const endpoints: QualifiedEndpoint[] = [];

    for (const entry of this.all()) {
      for (const endpoint of entry.adapter.endpoints ?? []) {
        endpoints.push({
          qualifiedName: `${entry.adapter.provider}.${endpoint.name}`,
          provider: entry.adapter.provider,
          tier: entry.tier,
          endpoint,
        });
      }
    }

    return endpoints;
  }

  /**
   * Finds one endpoint by its qualified name.
   *
   * The provider prefix is optional: a bare endpoint name resolves to the
   * highest-priority adapter that serves it.
   */
  resolveEndpoint(qualifiedName: string): QualifiedEndpoint | undefined {
    const separator = qualifiedName.indexOf(".");
    if (separator > 0) {
      const provider = qualifiedName.slice(0, separator);
      const name = qualifiedName.slice(separator + 1);
      return this.endpoints().find(
        (candidate) => candidate.provider === provider && candidate.endpoint.name === name,
      );
    }

    return this.endpoints().find((candidate) => candidate.endpoint.name === qualifiedName);
  }

  /**
   * Picks the best adapter for a tool call. The tool name is qualified with
   * the provider when the caller wants a specific integration.
   */
  resolveTool(qualifiedTool: string): { adapter: IntegrationAdapter; tool: string; tier: AdapterTier } {
    const separator = qualifiedTool.indexOf(".");
    if (separator > 0) {
      const provider = qualifiedTool.slice(0, separator);
      const tool = qualifiedTool.slice(separator + 1);
      const entry = this.byProvider(provider);
      if (!entry) {
        throw new AppError("NOT_FOUND", `Unknown integration provider "${provider}"`);
      }
      return { adapter: entry.adapter, tool, tier: entry.tier };
    }

    for (const entry of this.all()) {
      if (entry.adapter.capabilities.some((capability) => capability.name === qualifiedTool)) {
        return { adapter: entry.adapter, tool: qualifiedTool, tier: entry.tier };
      }
    }

    throw new AppError("NOT_FOUND", `Unknown tool "${qualifiedTool}"`);
  }

  /**
   * The provider catalogue shown in the console.
   *
   * `configured` and `missingEnv` are the plug-and-play contract: they tell
   * an operator exactly which environment variables are still needed before a
   * provider can be connected.
   */
  catalog(): Array<{
    provider: string;
    displayName: string;
    tier: AdapterTier;
    platforms: string[];
    verificationStatus: "verified" | "unverified";
    authStrategy: string;
    configured: boolean;
    missingEnv: string[];
    scopes: string[];
    documentationUrl: string | null;
    approvalGates: string[];
    capabilities: CapabilityDeclaration[];
  }> {
    return this.all().map((entry) => {
      const configured = entry.adapter.isConfigured(this.config);
      const oauth = oauthDescriptorForProvider(entry.adapter.provider, this.config);

      return {
        provider: entry.adapter.provider,
        displayName: entry.adapter.displayName,
        tier: entry.tier,
        platforms: [...entry.adapter.platforms],
        verificationStatus: entry.adapter.verificationStatus,
        authStrategy: oauth ? "oauth2_authorization_code" : authStrategyOf(entry.adapter.provider),
        configured,
        missingEnv: configured ? [] : missingEnvFor(entry.adapter.provider, this.config),
        scopes: oauth?.scopes ?? [],
        documentationUrl: documentationUrlOf(entry.adapter.provider),
        approvalGates: approvalGatesOf(entry.adapter.provider),
        capabilities: entry.adapter.capabilities,
      };
    });
  }
}

function authStrategyOf(provider: string): string {
  switch (provider) {
    case "ayrshare":
    case "upload-post":
      return "api_key";
    case "nango":
      return "nango_connection";
    default:
      return "api_key";
  }
}

function documentationUrlOf(provider: string): string | null {
  const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find((entry) => entry.provider === provider);
  return descriptor?.documentationUrl ?? null;
}

function approvalGatesOf(provider: string): string[] {
  const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find((entry) => entry.provider === provider);
  return descriptor ? [...descriptor.approvalGates] : [];
}

function missingEnvFor(provider: string, config: AppConfig): string[] {
  const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find((entry) => entry.provider === provider);
  if (!descriptor?.oauth) {
    switch (provider) {
      case "ayrshare":
        return config.providers.ayrshare.apiKey ? [] : ["AYRSHARE_API_KEY"];
      case "upload-post":
        return config.providers.uploadPost.apiKey ? [] : ["UPLOAD_POST_API_KEY"];
      case "nango":
        return config.providers.nango.secretKey ? [] : ["NANGO_SECRET_KEY"];
      default:
        return [];
    }
  }

  const missing = requiredEnvFor(descriptor.oauth.client, config);

  if (provider === "google" && !config.providers.googleAds.developerToken) {
    missing.push("GOOGLE_ADS_DEVELOPER_TOKEN");
  }

  return missing;
}

export type { ProviderCredentials };
