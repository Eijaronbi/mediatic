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
          message: "Started. Your routine is running now, and you can keep working.",
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the routine");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="stack">
      {error ? <ErrorNotice message={error} /> : null}
      {result ? (
        <div className="notice notice--ok">
          <span>Started</span>
          <span>{result.message}</span>
        </div>
      ) : null}

      <Card
        title="Routines that run on their own"
        subtitle="Set them once and they keep working while you get on with your business. Use Run now to see one through."
        flush
      >
        {catalog.loading ? <LoadingState /> : null}
        {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
        {catalog.data ? (
          <table className="table">
            <thead>
              <tr>
                <th>Routine</th>
                <th>When it runs</th>
                <th>Runs on its own</th>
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
                  <td className="muted">On a schedule, or when you ask</td>
                  <td>
                    <Badge tone={workflow.requiresActiveWorkflow ? "ok" : "neutral"}>
                      {workflow.requiresActiveWorkflow ? "Yes" : "Only when you ask"}
                    </Badge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--small"
                      disabled={busyKey === workflow.key || !tenantId}
                      onClick={() => void trigger(workflow.key)}
                    >
                      {busyKey === workflow.key ? "Starting…" : "Run now"}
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
