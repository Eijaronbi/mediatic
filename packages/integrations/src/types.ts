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
