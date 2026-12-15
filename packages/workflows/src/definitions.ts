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
    name: "Publish what you approved",
    description: "Looks for content you have approved and publishes it to your channels.",
    webhookPath: "mediatic/content/dispatch",
    queue: "publishing",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string", workspaceId: "string" },
  },
  {
    key: "nightly_analytics_pull",
    name: "Collect the numbers",
    description: "Brings in how your posts and campaigns did and keeps it for your reports.",
    webhookPath: "mediatic/analytics/nightly",
    queue: "analytics",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string" },
  },
  {
    key: "campaign_optimization_cycle",
    name: "Keep the campaigns healthy",
    description: "Checks how the campaigns are doing and suggests changes for your approval.",
    webhookPath: "mediatic/campaigns/optimize",
    queue: "agent-runs",
    requiresActiveWorkflow: true,
    payloadSchema: { tenantId: "string", workspaceId: "string" },
  },
  {
    key: "ads_pipeline",
    name: "Advertising, from idea to results",
    description:
      "Plans the advertising, researches the market, writes the copy, makes the pictures and the video, waits for your approval, publishes and reports what happened.",
    webhookPath: "mediatic/pipeline/ads",
    queue: "agent-runs",
    requiresActiveWorkflow: true,
    payloadSchema: {
      tenantId: "string",
      workspaceId: "string",
      objective: "string",
      brief: "string",
      budgetCap: "number",
      channels: "string",
    },
  },
  {
    key: "account_connection",
    name: "Connect a channel",
    description:
      "Connects one of your channels, checks that it works and keeps the connection healthy.",
    webhookPath: "mediatic/integrations/connect",
    queue: "integrations",
    requiresActiveWorkflow: true,
    payloadSchema: {
      tenantId: "string",
      provider: "string",
      platform: "string",
      connectionId: "string",
    },
  },
  {
    key: "approval_escalation",
    name: "Remind you about what is waiting",
    description: "Nudges you when something has been waiting for your decision for too long.",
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
