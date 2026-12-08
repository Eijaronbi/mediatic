export interface AgentCatalog {
  agents: Array<{
    key: string;
    name: string;
    kind: string;
    description: string;
    defaultModel: string;
    tools: string[];
    skills: string[];
    approvalTools: string[];
    requiresApproval: boolean;
    implementationStatus: string;
    systemPrompt: string;
  }>;
}

export interface AgentPromptResponse {
  agentKey: string;
  agentName?: string;
  systemPrompt: string;
  defaultPrompt?: string;
  source: "default" | "custom";
  updatedAt: string | null;
}

export type IntegrationTier = "direct" | "aggregator" | "fallback";
export type IntegrationVerificationStatus = "verified" | "unverified";
export type IntegrationAuthStrategy = "oauth2_authorization_code" | "api_key" | "nango_connection";

export interface IntegrationCatalog {
  providers: Array<{
    provider: string;
    displayName: string;
    tier: IntegrationTier;
    platforms: string[];
    verificationStatus: IntegrationVerificationStatus;
    authStrategy: IntegrationAuthStrategy;
    configured: boolean;
    missingEnv: string[];
    scopes: string[];
    documentationUrl: string | null;
    approvalGates: string[];
    capabilities: Array<{
      name: string;
      kind: string;
      risk: string;
      description: string;
      requiresApproval: boolean;
      platforms: string[];
    }>;
  }>;
  tiers: Record<IntegrationTier, string>;
}

export interface WorkflowCatalog {
  workflows: Array<{
    key: string;
    name: string;
    description: string;
    webhookPath: string;
    queue: string;
    requiresActiveWorkflow: boolean;
  }>;
}

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export interface MeResponse {
  user: { id: string; email: string };
  tenants: TenantSummary[];
}

export interface TenantResponse {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: string;
    plan: string;
    created_at: string;
  };
}

export interface Workspace {
  id: string;
  name: string;
  timezone: string;
  default_currency: string;
  created_at: string;
}

export interface Approval {
  id: string;
  kind: string;
  subject_type: string;
  subject_id: string;
  status: string;
  payload: Record<string, unknown> | null;
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  reason: string | null;
  created_at: string;
}

export interface ToolCall {
  id: string;
  run_id: string | null;
  tool_name: string;
  provider: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface IntegrationConnection {
  id: string;
  provider: string;
  platform: string;
  external_account_id: string;
  display_name: string | null;
  scopes: string[];
  status: string;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
  authorized_account_id?: string | null;
  authorized_account_name?: string | null;
}

export interface AgentToolsResponse {
  agent: string;
  tools: string[];
}

export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
  uptimeSeconds: number;
}

export interface ReadyResponse {
  ready: boolean;
  checks: Record<string, { ok: boolean; detail?: string }>;
}
