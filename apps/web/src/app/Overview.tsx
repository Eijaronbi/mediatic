import { useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type {
  AgentCatalog,
  Approval,
  HealthResponse,
  IntegrationCatalog,
  IntegrationConnection,
  ReadyResponse,
  TenantResponse,
  ToolCall,
  Workspace,
} from "../lib/types";
import { Badge, Card, EmptyState, ErrorNotice, Field, LoadingState, Stat, StatusDot } from "../components/ui";

export function Overview(): JSX.Element {
  const { token, tenant, tenants, reload } = useConsole();
  const tenantId = tenant?.id ?? null;

  const agents = useApi<AgentCatalog>("/v1/agents");
  const providers = useApi<IntegrationCatalog>("/v1/integrations/catalog");
  const health = useApi<HealthResponse>("/health");
  const ready = useApi<ReadyResponse>("/ready");
  const connections = useApi<{ connections: IntegrationConnection[] }>(
    tenantId ? `/v1/tenants/${tenantId}/integrations` : null,
    token,
  );
  const approvals = useApi<{ approvals: Approval[] }>(
    tenantId ? `/v1/tenants/${tenantId}/approvals` : null,
    token,
  );
  const toolCalls = useApi<{ toolCalls: ToolCall[] }>(
    tenantId ? `/v1/tenants/${tenantId}/tools` : null,
    token,
  );
  const tenantRecord = useApi<TenantResponse>(tenantId ? `/v1/tenants/${tenantId}` : null, token);
  const workspaces = useApi<{ workspaces: Workspace[] }>(
    tenantId ? `/v1/tenants/${tenantId}/workspaces` : null,
    token,
  );

  const pendingApprovals = (approvals.data?.approvals ?? []).filter(
    (approval) => approval.status === "pending",
  ).length;

  return (
    <>
      <div className="stat-grid">
        <Stat
          value={agents.data?.agents.length ?? "—"}
          label="Registered agents"
          hint="Roles available to this workspace"
        />
        <Stat
          value={connections.data?.connections.length ?? "—"}
          label="Connected channels"
          hint={providers.data ? `${providers.data.providers.length} providers supported` : undefined}
        />
        <Stat
          value={pendingApprovals}
          label="Pending approvals"
          hint="Actions waiting on a human decision"
        />
        <Stat
          value={workspaces.data?.workspaces.length ?? "—"}
          label="Workspaces"
          hint={tenant ? `Tenant ${tenant.slug}` : "No tenant selected"}
        />
      </div>

      <div className="split">
        <div className="stack">
          <Card
            title="Service status"
            subtitle="Probed from the API the console is talking to"
            actions={
              <button type="button" className="btn btn--small" onClick={() => ready.reload()}>
                Refresh
              </button>
            }
          >
            <div className="status-list">
              <div className="status-row">
                <StatusDot state={health.data?.status === "ok" ? "ok" : "bad"} />
                <span className="status-row__label">Core API</span>
                <span className="status-row__value">{health.data?.status ?? "unreachable"}</span>
              </div>
              <div className="status-row">
                <StatusDot state={ready.data?.checks.database?.ok ? "ok" : "bad"} />
                <span className="status-row__label">Database</span>
                <span className="status-row__value">
                  {ready.data?.checks.database?.detail ?? (ready.data?.checks.database?.ok ? "ready" : "down")}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={ready.data?.checks.n8n?.ok ? "ok" : "warn"} />
                <span className="status-row__label">Automation runtime</span>
                <span className="status-row__value">
                  {ready.data?.checks.n8n?.ok ? "ready" : (ready.data?.checks.n8n?.detail ?? "unknown")}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state="ok" />
                <span className="status-row__label">Uptime</span>
                <span className="status-row__value">
                  {health.data ? `${Math.floor(health.data.uptimeSeconds / 60)} minutes` : "—"}
                </span>
              </div>
            </div>
          </Card>

          <Card
            title="Recent tool calls"
            subtitle="The last executions the executor accepted for this tenant"
            flush
          >
            {toolCalls.loading ? <LoadingState /> : null}
            {toolCalls.error ? <ErrorNotice message={toolCalls.error} /> : null}
            {toolCalls.data && toolCalls.data.toolCalls.length === 0 ? (
              <EmptyState message="No tool calls recorded yet." />
            ) : null}
            {toolCalls.data && toolCalls.data.toolCalls.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Tool</th>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {toolCalls.data.toolCalls.map((call) => (
                    <tr key={call.id}>
                      <td>
                        <span className="mono">{call.tool_name}</span>
                      </td>
                      <td className="muted">{call.provider ?? "—"}</td>
                      <td>
                        <Badge tone={call.status === "executed" || call.status === "succeeded" ? "ok" : call.status === "failed" ? "bad" : "neutral"}>
                          {call.status}
                        </Badge>
                      </td>
                      <td className="muted mono">{new Date(call.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>
        </div>

        <div className="stack">
          {tenants.length === 0 ? (
            <CreateTenant onCreated={reload} token={token} />
          ) : (
            <Card title="Tenant" subtitle="The workspace every request is scoped to">
              <dl className="kv">
                <dt>Name</dt>
                <dd>{tenantRecord.data?.tenant.name ?? tenant?.name ?? "—"}</dd>
                <dt>Slug</dt>
                <dd className="mono">{tenantRecord.data?.tenant.slug ?? tenant?.slug ?? "—"}</dd>
                <dt>Plan</dt>
                <dd>{tenantRecord.data?.tenant.plan ?? "—"}</dd>
                <dt>Status</dt>
                <dd>
                  <Badge tone={tenantRecord.data?.tenant.status === "active" ? "ok" : "warn"}>
                    {tenantRecord.data?.tenant.status ?? "unknown"}
                  </Badge>
                </dd>
                <dt>Your role</dt>
                <dd>{tenant?.role ?? "—"}</dd>
              </dl>
            </Card>
          )}

          <Card title="Workspaces" subtitle="Isolated spaces inside the tenant" flush>
            {workspaces.loading ? <LoadingState /> : null}
            {workspaces.error ? <ErrorNotice message={workspaces.error} /> : null}
            {workspaces.data && workspaces.data.workspaces.length === 0 ? (
              <EmptyState message="No workspaces yet." />
            ) : null}
            {workspaces.data && workspaces.data.workspaces.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Workspace</th>
                    <th>Timezone</th>
                    <th>Currency</th>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.data.workspaces.map((workspace) => (
                    <tr key={workspace.id}>
                      <td>{workspace.name}</td>
                      <td className="muted mono">{workspace.timezone}</td>
                      <td className="muted mono">{workspace.default_currency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>

          <Card title="Approval queue" subtitle="Decisions that need a person" flush>
            {approvals.loading ? <LoadingState /> : null}
            {approvals.error ? <ErrorNotice message={approvals.error} /> : null}
            {approvals.data && approvals.data.approvals.length === 0 ? (
              <EmptyState message="Nothing is waiting for approval." />
            ) : null}
            {approvals.data && approvals.data.approvals.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th>Status</th>
                    <th>Requested</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.data.approvals.slice(0, 6).map((approval) => (
                    <tr key={approval.id}>
                      <td>{approval.kind}</td>
                      <td>
                        <Badge tone={approval.status === "pending" ? "warn" : approval.status === "approved" ? "ok" : "bad"}>
                          {approval.status}
                        </Badge>
                      </td>
                      <td className="muted mono">{new Date(approval.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}

function CreateTenant({ token, onCreated }: { token: string; onCreated: () => void }): JSX.Element {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await apiRequest("/v1/tenants", {
        method: "POST",
        token,
        body: { name, slug: slug.length > 0 ? slug : undefined },
      });
      onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the tenant");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Create your first tenant" subtitle="A tenant owns channels, agents and audit history">
      <form className="stack" onSubmit={(event) => void submit(event)}>
        {error ? <ErrorNotice message={error} /> : null}
        <Field label="Name">
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Northwind Media"
          />
        </Field>
        <Field label="Slug (optional)">
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="northwind-media"
          />
        </Field>
        <button type="submit" className="btn btn--primary" disabled={busy || name.length < 2}>
          {busy ? "Creating…" : "Create tenant"}
        </button>
      </form>
    </Card>
  );
}
