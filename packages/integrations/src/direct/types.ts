import type { CapabilityKind, Platform } from "@mediatic/shared";

export type AuthStrategy =
  | "oauth2_authorization_code"
  | "oauth2_client_credentials"
  | "api_key"
  | "nango_connection";

/**
 * How a token is attached to an outbound request.
 * Kept explicit per platform so each provider's documented auth style is
 * visible in one place rather than scattered through request code.
 */
export type CredentialPlacement =
  | "bearer"
  | "query_token"
  | "app_secret_proof"
  | "header_token"
  | "none";

export interface EndpointSpec {
  /** Tool name, unique within the platform descriptor. */
  name: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Path template. `{placeholder}` segments are filled from the call args. */
  path: string;
  /** Overrides the descriptor base URL for this endpoint only. */
  baseUrl?: string;
  kind: CapabilityKind;
  risk: "read" | "write" | "spend" | "destructive";
  requiresApproval: boolean;
  description: string;
  placement: CredentialPlacement;
  /** Static query parameters merged with runtime args. */
  query?: Record<string, string>;
  /** Body field mapping: arg name -> body key. Unmapped args are ignored. */
  bodyFields?: Record<string, string>;
  /**
   * Argument types for body fields that are not plain strings.
   *
   * Without this a model would send a budget as text and the provider would
   * reject it, so the agent layer reads these to build a correct schema.
   */
  bodyFieldTypes?: Record<string, "string" | "number" | "boolean">;
  /** Extra static headers (for example Google Ads developer-token). */
  headers?: Record<string, string>;
  /** Additional body fields sent verbatim as static values. */
  staticBody?: Record<string, unknown>;
}

/** Provider families that own an OAuth application registration. */
export type OAuthClientKey =
  | "meta"
  | "google"
  | "tiktok"
  | "linkedin"
  | "x"
  | "pinterest"
  | "reddit"
  | "snapchat";

export interface OAuthDescriptor {
  /** Where the tenant is sent to grant access. */
  authorizationUrl: string;
  /** Where the authorization code is exchanged for tokens. */
  tokenUrl: string;
  /** Scopes requested by default. */
  scopes: string[];
  /** Which application registration supplies the client id and secret. */
  client: OAuthClientKey;
  /** Query and form parameter name used for the client id. */
  clientParam?: "client_id" | "client_key";
  /** Providers that require PKCE (public clients without a usable secret). */
  pkce?: boolean;
  /** Token endpoint authentication style. */
  tokenAuth?: "body" | "basic";
  /** Extra parameters sent with the authorization request. */
  authorizeParams?: Record<string, string>;
  /** Whether the provider issues refresh tokens. */
  supportsRefresh?: boolean;
}

export interface PlatformDescriptor {
  /** Provider key, matches integration_connections.provider. */
  provider: string;
  displayName: string;
  platform: Platform;
  auth: AuthStrategy;
  baseUrl: string;
  documentationUrl: string;
  /** Approval gates that must be cleared before this platform is usable. */
  approvalGates: string[];
  /** Maximum published posts per 24h per account where documented. */
  publishingLimits?: { posts: number; windowHours: number };
  /** OAuth configuration for the authorization-code flow. */
  oauth?: OAuthDescriptor;
  /**
   * A cheap read endpoint used to prove a connection works once credentials
   * arrive. Executed by the connection verification endpoint.
   */
  verifyEndpoint?: EndpointSpec;
  endpoints: EndpointSpec[];
}
