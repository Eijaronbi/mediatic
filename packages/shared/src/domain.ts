export const PLATFORMS = [
  "meta",
  "google",
  "tiktok",
  "linkedin",
  "x",
  "pinterest",
  "reddit",
  "snapchat",
  "whatsapp",
  "youtube",
] as const;

export type Platform = (typeof PLATFORMS)[number];

export const CONTENT_OBJECTIVES = [
  "awareness",
  "traffic",
  "engagement",
  "leads",
  "sales",
] as const;

export type ContentObjective = (typeof CONTENT_OBJECTIVES)[number];

export const AGENT_KINDS = [
  "strategist",
  "researcher",
  "copywriter",
  "designer",
  "publisher",
  "media_buyer",
  "analyst",
  "optimizer",
  "approver",
] as const;

export type AgentKind = (typeof AGENT_KINDS)[number];

export const AGENT_STATUSES = ["draft", "active", "paused", "retired"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const RUN_STATUSES = ["queued", "running", "succeeded", "failed", "cancelled", "awaiting_approval"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const JOB_STATUSES = ["queued", "active", "completed", "failed", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "expired", "auto_approved"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const CAPABILITY_KINDS = [
  "publish",
  "publish_media",
  "read_content",
  "read_analytics",
  "comment",
  "message",
  "create_campaign",
  "update_campaign",
  "pause_campaign",
  "create_audience",
  "oauth",
] as const;

export type CapabilityKind = (typeof CAPABILITY_KINDS)[number];

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended" | "closed";
  plan: "free" | "starter" | "growth" | "enterprise";
  createdAt: string;
}

export interface Workspace {
  id: string;
  tenantId: string;
  name: string;
  timezone: string;
  defaultCurrency: string;
}

export interface Membership {
  tenantId: string;
  userId: string;
  role: "owner" | "admin" | "marketer" | "analyst" | "approver" | "viewer";
}

export interface IntegrationConnection {
  id: string;
  tenantId: string;
  workspaceId: string;
  provider: string;
  platform: Platform;
  externalAccountId: string;
  displayName: string;
  scopes: string[];
  status: "pending" | "connected" | "error" | "revoked" | "expired";
  expiresAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface AgentDefinition {
  id: string;
  tenantId: string;
  workspaceId: string;
  key: string;
  name: string;
  kind: AgentKind;
  status: AgentStatus;
  model: string;
  instructions: string;
  toolPolicy: ToolPolicy;
  requiresApproval: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToolPolicy {
  allow: string[];
  deny: string[];
  requireApproval: string[];
  maxDailySpend?: number;
  maxDailyActions?: number;
}

export interface AgentRun {
  id: string;
  tenantId: string;
  workspaceId: string;
  agentId: string;
  status: RunStatus;
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface ToolCall {
  id: string;
  runId: string;
  tenantId: string;
  toolName: string;
  provider: string;
  arguments: Record<string, unknown>;
  status: "proposed" | "approved" | "executed" | "failed" | "rejected";
  result: unknown;
  errorMessage: string | null;
  createdAt: string;
}

export interface ContentItem {
  id: string;
  tenantId: string;
  workspaceId: string;
  title: string;
  body: string;
  objective: ContentObjective;
  status: "draft" | "in_review" | "approved" | "scheduled" | "published" | "failed";
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  tenantId: string;
  workspaceId: string;
  platform: Platform;
  externalCampaignId: string | null;
  name: string;
  objective: ContentObjective;
  status: "draft" | "active" | "paused" | "completed" | "archived";
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalRequest {
  id: string;
  tenantId: string;
  workspaceId: string;
  kind: "content" | "campaign" | "budget_change";
  subjectId: string;
  status: ApprovalStatus;
  requestedBy: string;
  decidedBy: string | null;
  decidedAt: string | null;
  reason: string | null;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  tenantId: string | null;
  actorId: string | null;
  actorType: "user" | "agent" | "system" | "webhook";
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface BackgroundJob {
  id: string;
  tenantId: string;
  workspaceId: string | null;
  queue: string;
  kind: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
  lastError: string | null;
  scheduledFor: string | null;
  createdAt: string;
  updatedAt: string;
}
