import { useState } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type { WorkflowCatalog } from "../lib/types";
import { Badge, Card, ErrorNotice, LoadingState } from "../components/ui";

export function Workflows(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;

  const catalog = useApi<WorkflowCatalog>("/v1/workflows");
  const [result, setResult] = useState<{ key: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const trigger = async (workflowKey: string): Promise<void> => {
    if (!tenantId) return;

    setBusyKey(workflowKey);
    setError(null);
    setResult(null);

    try {
      const response = await apiRequest<{ workflow: string; result?: unknown; error?: { message: string } }>(
        `/v1/tenants/${tenantId}/workflows/${workflowKey}/trigger`,
        { method: "POST", token, body: {} },
      );

      if (response.error) {
        setError(response.error.message);
      } else {
        setResult({
          key: workflowKey,
          message: `Triggered ${response.workflow}. The automation runtime accepted the webhook.`,
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not trigger the workflow");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="stack">
      {error ? <ErrorNotice message={error} /> : null}
      {result ? (
        <div className="notice notice--ok">
          <span>Workflow triggered</span>
          <span>{result.message}</span>
        </div>
      ) : null}

      <Card
        title="Routines that run on their own"
        subtitle="Set them once and they keep working while you get on with your business"
        flush
      >
        {catalog.loading ? <LoadingState /> : null}
        {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
        {catalog.data ? (
          <table className="table">
            <thead>
              <tr>
                <th>Workflow</th>
                <th>Webhook</th>
                <th>Queue</th>
                <th>Active workflow required</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {catalog.data.workflows.map((workflow) => (
                <tr key={workflow.key}>
                  <td>
                    <strong>{workflow.name}</strong>
                    <div className="muted">{workflow.description}</div>
                  </td>
                  <td className="table__tools">{workflow.webhookPath}</td>
                  <td className="muted mono">{workflow.queue}</td>
                  <td>
                    <Badge tone={workflow.requiresActiveWorkflow ? "warn" : "neutral"}>
                      {workflow.requiresActiveWorkflow ? "yes" : "no"}
                    </Badge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--small"
                      disabled={busyKey === workflow.key || !tenantId}
                      onClick={() => void trigger(workflow.key)}
                    >
                      {busyKey === workflow.key ? "Triggering…" : "Trigger"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
    </div>
  );
}
