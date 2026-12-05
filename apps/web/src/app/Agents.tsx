import { useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type { AgentCatalog, AgentToolsResponse } from "../lib/types";
import { Badge, Card, ErrorNotice, Field, LoadingState } from "../components/ui";

export function Agents(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;
  const catalog = useApi<AgentCatalog>("/v1/agents");

  const [selected, setSelected] = useState<string | null>(null);
  const [runInput, setRunInput] = useState('{\n  "brief": "Launch the spring collection across paid social"\n}');
  const [runResult, setRunResult] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tools = useApi<AgentToolsResponse>(
    tenantId && selected ? `/v1/tenants/${tenantId}/agents/${selected}/tools` : null,
    token,
  );

  const runAgent = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || !selected) return;

    setBusy(true);
    setRunError(null);
    setRunResult(null);

    let input: unknown = {};
    try {
      input = JSON.parse(runInput) as unknown;
    } catch {
      setRunError("The brief must be valid JSON.");
      setBusy(false);
      return;
    }

    try {
      const response = await apiRequest<{ runId: string; status: string; agent: string }>(
        `/v1/tenants/${tenantId}/agents/${selected}/runs`,
        { method: "POST", token, body: { input, async: true } },
      );
      setRunResult(`Run ${response.runId} for ${response.agent} is ${response.status}.`);
    } catch (cause) {
      setRunError(cause instanceof Error ? cause.message : "Could not queue the run");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="split">
      <Card title="Agent registry" subtitle="Every role the platform can run, with its declared tools" flush>
        {catalog.loading ? <LoadingState /> : null}
        {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
        {catalog.data ? (
          <table className="table">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Kind</th>
                <th>Tools</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {catalog.data.agents.map((agent) => (
                <tr
                  key={agent.key}
                  onClick={() => setSelected(agent.key)}
                  style={{ cursor: "pointer" }}
                  aria-selected={selected === agent.key}
                >
                  <td>
                    <strong>{agent.name}</strong>
                    <div className="muted mono">{agent.key}</div>
                  </td>
                  <td className="muted">{agent.kind}</td>
                  <td>
                    <span className="table__tools">{agent.tools.join(" · ") || "—"}</span>
                  </td>
                  <td>
                    <Badge tone={agent.requiresApproval ? "warn" : "neutral"}>
                      {agent.requiresApproval ? "approval" : "autonomous"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      <div className="stack">
        <Card
          title={selected ? `Allowed tools · ${selected}` : "Allowed tools"}
          subtitle="The executor's filtered view of what this agent may request"
        >
          {!selected ? (
            <p className="muted">Select an agent to inspect the tools it is allowed to call.</p>
          ) : null}
          {tools.loading ? <LoadingState /> : null}
          {tools.error ? <ErrorNotice message={tools.error} /> : null}
          {tools.data ? (
            <div className="row">
              {tools.data.tools.length > 0 ? (
                tools.data.tools.map((tool) => (
                  <Badge key={tool} tone="neutral">
                    {tool}
                  </Badge>
                ))
              ) : (
                <p className="muted">The policy denies every tool for this agent.</p>
              )}
            </div>
          ) : null}
        </Card>

        <Card title="Queue a run" subtitle="The agent proposes; the executor decides what actually happens">
          <form className="stack" onSubmit={(event) => void runAgent(event)}>
            {runError ? <ErrorNotice message={runError} /> : null}
            {runResult ? (
              <div className="notice notice--ok">
                <span>Queued</span>
                <span>{runResult}</span>
              </div>
            ) : null}
            <Field label="Agent">
              <select value={selected ?? ""} onChange={(event) => setSelected(event.target.value)}>
                <option value="">Select an agent</option>
                {(catalog.data?.agents ?? []).map((agent) => (
                  <option key={agent.key} value={agent.key}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Brief (JSON)">
              <textarea value={runInput} onChange={(event) => setRunInput(event.target.value)} rows={6} />
            </Field>
            <button type="submit" className="btn btn--primary" disabled={!selected || !tenantId || busy}>
              {busy ? "Queueing…" : "Queue run"}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
