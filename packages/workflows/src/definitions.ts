export interface WorkflowDefinition {
  key: string;
  name: string;
  description: string;
  /** n8n webhook path that triggers the workflow. */
  webhookPath: string;
  /** Queue that processes the work once n8n calls back into the API. */
  queue: string;
  /** Whether the workflow must be active in n8n for this to work. */
  requiresActiveWorkflow: boolean;
  /** Payload contract the API sends to n8n. */
  payloadSchema: {
    tenantId: string;
    workspaceId?: string;
    runId?: string;
    [key: string]: unknown;
  };
}

/**
 * Catalogue of automations executed by n8n.
 *
 * Each entry is a named automation with a stable webhook path. The API owns
 * the business logic; n8n owns the scheduling, chaining and third-party glue
 * that benefits from a visual workflow runtime.
 */
export const WORKFLOW_DEFINITIONS: WorkflowDefinition[] = [
  {
    key: "daily_content_dispatch",
    name: "Daily content dispatch",
    description: "Picks due content for the day and enqueues publishing jobs per platform.",
    webhookPath: "mediatic/content/dispatch",
    queue: "publishing",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string", workspaceId: "string" },
  },
  {
    key: "nightly_analytics_pull",
    name: "Nightly analytics pull",
    description: "Pulls platform performance data and stores daily snapshots.",
    webhookPath: "mediatic/analytics/nightly",
    queue: "analytics",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string" },
  },
  {
    key: "campaign_optimization_cycle",
    name: "Campaign optimization cycle",
    description: "Reads campaign performance and proposes budget changes for approval.",
    webhookPath: "mediatic/campaigns/optimize",
    queue: "agent-runs",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string", workspaceId: "string" },
  },
  {
    key: "approval_escalation",
    name: "Approval escalation",
    description: "Notifies approvers when a pending approval ages past its window.",
    webhookPath: "mediatic/approvals/escalate",
    queue: "approvals",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string" },
  },
];

export function workflowByKey(key: string): WorkflowDefinition | undefined {
  return WORKFLOW_DEFINITIONS.find((workflow) => workflow.key === key);
}

export function workflowByWebhookPath(path: string): WorkflowDefinition | undefined {
  return WORKFLOW_DEFINITIONS.find((workflow) => workflow.webhookPath === path);
}
