import { useState } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type { Approval } from "../lib/types";
import { Badge, Card, EmptyState, ErrorNotice, Field, LoadingState } from "../components/ui";
import { approvalCopy, statusName, timeAgo } from "../lib/labels";

export function Approvals(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;

  const approvals = useApi<{ approvals: Approval[] }>(
    tenantId ? `/v1/tenants/${tenantId}/approvals` : null,
    token,
  );

  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const decide = async (approvalId: string, decision: "approved" | "rejected"): Promise<void> => {
    if (!tenantId) return;

    setBusyId(approvalId);
    setError(null);

    try {
      await apiRequest(`/v1/tenants/${tenantId}/approvals/${approvalId}/decision`, {
        method: "POST",
        token,
        body: { decision, ...(reason.length > 0 ? { reason } : {}) },
      });
      setReason("");
      approvals.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record your decision");
    } finally {
      setBusyId(null);
    }
  };

  const pending = (approvals.data?.approvals ?? []).filter((approval) => approval.status === "pending");
  const decided = (approvals.data?.approvals ?? []).filter((approval) => approval.status !== "pending");

  return (
    <div className="stack">
      {error ? <ErrorNotice message={error} /> : null}

      <Card
        title="Waiting for you"
        subtitle="Your team asks before anything goes live or spends money. Say yes, or say no."
        flush
      >
        {approvals.loading ? <LoadingState label="Loading what is waiting" /> : null}
        {approvals.error ? <ErrorNotice message={approvals.error} /> : null}
        {approvals.data && pending.length === 0 ? (
          <EmptyState message="Nothing is waiting for you. Your team is working." />
        ) : null}
        {pending.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>What they want to do</th>
                <th>Details</th>
                <th>Asked</th>
                <th>Your answer</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((approval) => {
                const copy = approvalCopy(approval.kind, approval.payload);
                return (
                  <tr key={approval.id}>
                    <td>
                      <strong>{copy.title}</strong>
                      <div className="muted">{copy.detail}</div>
                    </td>
                    <td className="muted">{copy.action}</td>
                    <td className="muted">{timeAgo(approval.created_at)}</td>
                    <td>
                      <div className="row">
                        <button
                          type="button"
                          className="btn btn--small btn--primary"
                          disabled={busyId === approval.id}
                          onClick={() => void decide(approval.id, "approved")}
                        >
                          Yes, do it
                        </button>
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busyId === approval.id}
                          onClick={() => void decide(approval.id, "rejected")}
                        >
                          No, skip it
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </Card>

      <Card
        title="Add a note"
        subtitle="Optional. Say why, so you can understand the decision later."
      >
        <Field label="Your note">
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="The launch campaign already uses this budget"
          />
        </Field>
        <p className="muted" style={{ marginTop: "10px" }}>
          Write your note first, then choose yes or no. The note is stored with your decision.
        </p>
      </Card>

      <Card title="Already decided" subtitle="What you approved, what you turned down, and why" flush>
        {decided.length === 0 ? (
          <EmptyState message="No decisions yet. The ones you make will show up here." />
        ) : null}
        {decided.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Your answer</th>
                <th>Your note</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {decided.map((approval) => (
                <tr key={approval.id}>
                  <td>{approvalCopy(approval.kind, approval.payload).title}</td>
                  <td>
                    <Badge tone={approval.status === "approved" ? "ok" : "bad"}>
                      {statusName(approval.status)}
                    </Badge>
                  </td>
                  <td className="muted">{approval.reason ?? "No note"}</td>
                  <td className="muted">
                    {approval.decided_at ? timeAgo(approval.decided_at) : "—"}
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
