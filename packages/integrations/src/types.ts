import type { AppConfig } from "@mediatic/config";
import type { CapabilityKind, Platform } from "@mediatic/shared";

export type ToolRisk = "read" | "write" | "spend" | "destructive";

export interface CapabilityDeclaration {
  /** Stable tool identifier, namespaced by the adapter at registration. */
  name: string;
  kind: CapabilityKind;
  risk: ToolRisk;
  description: string;
  /** True when a human approval step is required before execution. */
  requiresApproval: boolean;
  /** Platforms this capability applies to. */
  platforms: Platform[];
}

/**
 * An endpoint as the agent layer sees it: what it does and what arguments it
 * takes. Adapters that speak to a single platform's HTTP API publish the full
 * shape; adapters that proxy a family of endpoints publish only the basics.
 */
export interface AdapterEndpoint {
  /** Endpoint name, unique within the provider. */
  name: string;
  kind: CapabilityKind;
  risk: ToolRisk;
  description: string;
  /** True when a human approval step is required before execution. */
  requiresApproval: boolean;
  /** Path template. `{placeholder}` segments are filled from the call args. */
  path?: string;
  /** Body field mapping: argument name -> body key. */
  bodyFields?: Record<string, string>;
  /** Argument types, where they differ from the default string. */
  bodyFieldTypes?: Record<string, "string" | "number" | "boolean">;
  /** Static query parameters merged with runtime args. */
  query?: Record<string, string>;
}

/**
 * Credentials are resolved by the integration layer only. Agents receive
 * opaque connection handles, never raw tokens.
 */
export interface ProviderCredentials {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string | null;
  developerToken?: string;
  apiKey?: string;
  appId?: string;
  appSecret?: string;
  adAccountId?: string;
  customerId?: string;
  externalAccountId?: string;
  scopes?: string[];
  metadata?: Record<string, unknown>;
}

export interface IntegrationContext {
  tenantId: string;
  workspaceId: string;
  connectionId: string;
  externalAccountId: string;
  credentials: ProviderCredentials;
}

export interface ExecuteOptions {
  timeoutMs?: number;
  retries?: number;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/**
 * Every external platform is reached through one of these adapters.
 * Adapters are the only code permitted to hold provider credentials.
 */
export interface IntegrationAdapter {
  readonly provider: string;
  readonly displayName: string;
  readonly platforms: readonly Platform[];
  readonly capabilities: CapabilityDeclaration[];
  /**
   * The endpoints this adapter serves, when it can describe them.
   *
   * The agent layer uses this to give a model an accurate argument schema
   * instead of a generic "figure it out" object.
   */
  readonly endpoints?: readonly AdapterEndpoint[];
  /**
   * Whether the adapter has been exercised against the live provider API.
   * "unverified" adapters are refused in production until a live test exists.
   */
  readonly verificationStatus: "verified" | "unverified";
  isConfigured(config: AppConfig): boolean;
  execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown>;
}
