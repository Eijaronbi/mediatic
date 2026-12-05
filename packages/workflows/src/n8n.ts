import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";

export interface N8nWorkflowDefinition {
  /** Workflow name used in n8n. */
  name: string;
  /** n8n workflow id, discovered from the n8n API when absent. */
  workflowId?: string;
  /** Webhook path, when the workflow is triggered by a webhook. */
  webhookPath?: string;
  description: string;
  /** Whether this workflow must be active in n8n for the trigger to work. */
  requiresActiveWorkflow: boolean;
}

export interface N8nTriggerResult {
  workflow: string;
  executionId?: string;
  delivered: boolean;
  response: unknown;
}

/**
 * Client for the n8n automation engine.
 *
 * n8n is the execution engine for scheduled and event-driven automations.
 * It is deliberately not the primary backend: the API owns business logic
 * and the database, and n8n is invoked through narrow, named workflows.
 */
export class N8nClient {
  constructor(private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.n8n.baseUrl);
  }

  /**
   * Triggers a workflow through its production webhook. This is the
   * preferred path because it does not require an n8n API key.
   */
  async triggerWebhook(
    webhookPath: string,
    payload: Record<string, unknown>,
  ): Promise<N8nTriggerResult> {
    const url = `${this.config.n8n.webhookBaseUrl.replace(/\/+$/, "")}/${webhookPath.replace(/^\/+/, "")}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const body = await readBody(response);

    if (!response.ok) {
      throw new AppError("INTEGRATION_ERROR", `n8n webhook ${webhookPath} failed with ${response.status}`, {
        details: { webhookPath, status: response.status },
      });
    }

    return {
      workflow: webhookPath,
      delivered: true,
      response: body,
    };
  }

  /** Lists workflows through the n8n REST API. Requires N8N_API_KEY. */
  async listWorkflows(): Promise<Array<{ id: string; name: string; active: boolean }>> {
    if (!this.config.n8n.apiKey) {
      throw new AppError("CONFIGURATION_ERROR", "N8N_API_KEY is required for workflow administration");
    }

    const response = await fetch(`${this.config.n8n.baseUrl.replace(/\/+$/, "")}/api/v1/workflows`, {
      headers: { "X-N8N-API-KEY": this.config.n8n.apiKey },
    });

    if (!response.ok) {
      throw new AppError("INTEGRATION_ERROR", `n8n workflow list failed with ${response.status}`);
    }

    const payload = (await response.json()) as {
      data?: Array<{ id: string; name: string; active: boolean }>;
    };
    return payload.data ?? [];
  }

  async activateWorkflow(workflowId: string): Promise<void> {
    if (!this.config.n8n.apiKey) {
      throw new AppError("CONFIGURATION_ERROR", "N8N_API_KEY is required for workflow administration");
    }

    const response = await fetch(
      `${this.config.n8n.baseUrl.replace(/\/+$/, "")}/api/v1/workflows/${workflowId}/activate`,
      {
        method: "POST",
        headers: { "X-N8N-API-KEY": this.config.n8n.apiKey },
      },
    );

    if (!response.ok) {
      throw new AppError("INTEGRATION_ERROR", `n8n workflow activation failed with ${response.status}`);
    }
  }

  async health(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.n8n.baseUrl.replace(/\/+$/, "")}/healthz`, {
        signal: AbortSignal.timeout(3_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
