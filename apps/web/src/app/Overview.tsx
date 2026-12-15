import { useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import { navigate } from "../hooks/useHashPath";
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
import {
  actionName,
  approvalCopy,
  channelName,
  planName,
  roleName,
  statusName,
  timeAgo,
} from "../lib/labels";

export function Overview(): JSX.Element {
  const { token, tenant, tenants, reload } = useConsole();
  const tenantId = tenant?.id ?? null;

  const [brief, setBrief] = useState("");
  const [briefError, setBriefError] = useState<string | null>(null);
  const [briefResult, setBriefResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sendBrief = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || brief.trim().length === 0) return;

    setBusy(true);
    setBriefError(null);
    setBriefResult(null);

    try {
      await apiRequest<{ runId: string; agent: string }>(
        `/v1/tenants/${tenantId}/agents/strategist/runs`,
        { method: "POST", token, body: { input: { brief: brief.trim() }, async: true } },
      );
      setBriefResult("Your team picked it up. Watch it appear under Waiting for you.");
      setBrief("");
    } catch (cause) {
      setBriefError(cause instanceof Error ? cause.message : "Could not send your request");
    } finally {
      setBusy(false);
    }
  };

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

  const connectedCount = connections.data?.connections.length ?? 0;

  const steps = [
    {
      done: connectedCount > 0,
      label: "Connect a channel",
      detail: "One click for the accounts you already use.",
      go: "/console/integrations",
    },
    {
      done: Boolean(tenant),
      label: "Name your business",
      detail: "Your team uses this to write in your voice.",
      go: "/console/settings",
    },
    {
      done: false,
      label: "Ask for your first thing",
      detail: "Ask for a plan, a post or a review above.",
      go: "/console/agents",
    },
    {
      done: pendingApprovals > 0,
      label: "Approve your first action",
      detail: "You stay in charge of everything that goes live.",
      go: "/console/approvals",
    },
  ];

  return (
    <>
      <Card
        title="What do you want done?"
        subtitle="Say it in plain words. Your team does the work and asks you before anything goes live or spends money."
      >
        <form className="stack" onSubmit={(event) => void sendBrief(event)}>
          {briefError ? <ErrorNotice message={briefError} /> : null}
          {briefResult ? (
            <div className="notice notice--ok">
              <span>On it</span>
              <span>{briefResult}</span>
            </div>
          ) : null}
          <Field label="Your request">
            <textarea
              value={brief}
              onChange={(event) => setBrief(event.target.value)}
              rows={3}
              placeholder="Three posts for next week about our new collection, and a review of last week"
            />
          </Field>
          <div className="row">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={!tenantId || busy || brief.trim().length === 0}
            >
              {busy ? "Starting…" : "Start"}
            </button>
            {[
              "Plan next week's content",
              "Review last week's numbers",
              "Find new audiences for us",
            ].map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => setBrief(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </form>
      </Card>

      <div className="stat-grid">
        <Stat
          value={agents.data?.agents.length ?? "—"}
          label="People on your team"
          hint="They cover research, writing, publishing, ads and reports"
        />
        <Stat
          value={connections.data?.connections.length ?? "—"}
          label="Channels connected"
          hint={providers.data ? `${providers.data.providers.length} channels you can use` : undefined}
        />
        <Stat
          value={pendingApprovals}
          label="Waiting for you"
          hint="Nothing happens until you say yes"
        />
        <Stat
          value={workspaces.data?.workspaces.length ?? "—"}
          label="Spaces"
          hint={tenant ? tenant.name : "No business selected"}
        />
      </div>

      <Card
        title="Getting started"
        subtitle="Four steps to your first result. Pick one to go there."
        actions={
          <button type="button" className="btn btn--small" onClick={() => navigate("/console/guide")}>
            Full walkthrough
          </button>
        }
      >
        <ol className="checklist">
          {steps.map((step) => (
            <li key={step.label}>
              <button type="button" className="checklist__item" onClick={() => navigate(step.go)}>
                <span className={step.done ? "checklist__mark checklist__mark--done" : "checklist__mark"}>
                  {step.done ? "✓" : "○"}
                </span>
                <span className="checklist__body">
                  <strong>{step.label}</strong>
                  <span className="muted">{step.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Card>

      <div className="split">
        <div className="stack">
          <Card
            title="Everything is working"
            subtitle="A quick look at the parts that keep your team running"
            actions={
              <button type="button" className="btn btn--small" onClick={() => ready.reload()}>
                Refresh
              </button>
            }
          >
            <div className="status-list">
              <div className="status-row">
                <StatusDot state={health.data?.status === "ok" ? "ok" : "bad"} />
                <span className="status-row__label">Your team</span>
                <span className="status-row__value">{health.data?.status === "ok" ? "Working" : "Not working"}</span>
              </div>
              <div className="status-row">
                <StatusDot state={ready.data?.checks.database?.ok ? "ok" : "bad"} />
                <span className="status-row__label">Your records</span>
                <span className="status-row__value">
                  {ready.data?.checks.database ? (ready.data.checks.database.ok ? "Working" : "Not working") : "Not known yet"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={ready.data?.checks.n8n?.ok ? "ok" : "warn"} />
                <span className="status-row__label">Scheduled work</span>
                <span className="status-row__value">
                  {ready.data?.checks.n8n ? (ready.data.checks.n8n.ok ? "Working" : "Not working") : "Not known yet"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state="ok" />
                <span className="status-row__label">Running for</span>
                <span className="status-row__value">
                  {health.data ? `${Math.floor(health.data.uptimeSeconds / 60)} minutes` : "—"}
                </span>
              </div>
            </div>
          </Card>

          <Card
            title="What your team has done"
            subtitle="The last actions they took, newest first"
            flush
          >
            {toolCalls.loading ? <LoadingState /> : null}
            {toolCalls.error ? <ErrorNotice message={toolCalls.error} /> : null}
            {toolCalls.data && toolCalls.data.toolCalls.length === 0 ? (
              <EmptyState message="Nothing yet. Ask for something above and the first result shows up here." />
            ) : null}
            {toolCalls.data && toolCalls.data.toolCalls.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Channel</th>
                    <th>Result</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {toolCalls.data.toolCalls.map((call) => (
                    <tr key={call.id}>
                      <td>{actionName(call.tool_name)}</td>
                      <td className="muted">{channelName(call.provider) || "—"}</td>
                      <td>
                        <Badge tone={call.status === "executed" || call.status === "succeeded" ? "ok" : call.status === "failed" ? "bad" : "neutral"}>
                          {statusName(call.status)}
                        </Badge>
                      </td>
                      <td className="muted">{timeAgo(call.created_at)}</td>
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
            <Card title="Your business" subtitle="Everything your team does belongs to this business">
              <dl className="kv">
                <dt>Name</dt>
                <dd>{tenantRecord.data?.tenant.name ?? tenant?.name ?? "—"}</dd>
                <dt>Short link</dt>
                <dd className="mono">{tenantRecord.data?.tenant.slug ?? tenant?.slug ?? "—"}</dd>
                <dt>Plan</dt>
                <dd>{planName(tenantRecord.data?.tenant.plan) || "—"}</dd>
                <dt>Status</dt>
                <dd>
                  <Badge tone={tenantRecord.data?.tenant.status === "active" ? "ok" : "warn"}>
                    {tenantRecord.data?.tenant.status === "active" ? "Active" : "Not active yet"}
                  </Badge>
                </dd>
                <dt>Your access</dt>
                <dd>{roleName(tenant?.role) || "—"}</dd>
              </dl>
            </Card>
          )}

          <Card title="Spaces" subtitle="Separate areas inside your business, for a brand or a campaign" flush>
            {workspaces.loading ? <LoadingState /> : null}
            {workspaces.error ? <ErrorNotice message={workspaces.error} /> : null}
            {workspaces.data && workspaces.data.workspaces.length === 0 ? (
              <EmptyState message="No spaces yet. Your business starts with one." />
            ) : null}
            {workspaces.data && workspaces.data.workspaces.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Space</th>
                    <th>Days are in</th>
                    <th>Money is in</th>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.data.workspaces.map((workspace) => (
                    <tr key={workspace.id}>
                      <td>{workspace.name}</td>
                      <td className="muted">Time zone</td>
                      <td className="muted">Money in {workspace.default_currency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>

          <Card title="Waiting for you" subtitle="Decisions only you can make" flush>
            {approvals.loading ? <LoadingState /> : null}
            {approvals.error ? <ErrorNotice message={approvals.error} /> : null}
            {approvals.data && approvals.data.approvals.length === 0 ? (
              <EmptyState message="Nothing is waiting for you. Your team is working." />
            ) : null}
            {approvals.data && approvals.data.approvals.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>What they want to do</th>
                    <th>Status</th>
                    <th>Asked</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.data.approvals.slice(0, 6).map((approval) => (
                    <tr key={approval.id}>
                      <td>{approvalCopy(approval.kind, approval.payload).title}</td>
                      <td>
                        <Badge tone={approval.status === "pending" ? "warn" : approval.status === "approved" ? "ok" : "bad"}>
                          {statusName(approval.status)}
                        </Badge>
                      </td>
                      <td className="muted">{timeAgo(approval.created_at)}</td>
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
      setError(cause instanceof Error ? cause.message : "Could not set up your business");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Set up your business" subtitle="One place for your channels, your team and your history">
      <form className="stack" onSubmit={(event) => void submit(event)}>
        {error ? <ErrorNotice message={error} /> : null}
        <Field label="Business name">
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="the name your customers know you by"
          />
        </Field>
        <Field label="Short link (optional)">
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="a short name for your address"
          />
        </Field>
        <button type="submit" className="btn btn--primary" disabled={busy || name.length < 2}>
          {busy ? "Setting up…" : "Set up my business"}
        </button>
      </form>
    </Card>
  );
}
