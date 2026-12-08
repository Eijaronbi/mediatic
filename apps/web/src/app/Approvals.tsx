import { useState } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type { Approval } from "../lib/types";
import { Badge, Card, EmptyState, ErrorNotice, Field, LoadingState } from "../components/ui";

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
      setError(cause instanceof Error ? cause.message : "Could not record the decision");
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
        subtitle="Nothing goes live or spends money until you say yes here"
        flush
      >
        {approvals.loading ? <LoadingState /> : null}
        {approvals.error ? <ErrorNotice message={approvals.error} /> : null}
        {approvals.data && pending.length === 0 ? (
          <EmptyState message="Nothing is waiting for approval." />
        ) : null}
        {pending.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Subject</th>
                <th>Requested</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((approval) => (
                <tr key={approval.id}>
                  <td>
                    <strong>{approval.kind}</strong>
                    <div className="muted mono">{approval.id}</div>
                  </td>
                  <td className="muted">
                    {approval.subject_type} · {approval.subject_id}
                  </td>
                  <td className="muted mono">{new Date(approval.created_at).toLocaleString()}</td>
                  <td>
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={busyId === approval.id}
                        onClick={() => void decide(approval.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn--small"
                        disabled={busyId === approval.id}
                        onClick={() => void decide(approval.id, "rejected")}
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      <Card title="Add a note" subtitle="Your reason is stored with the decision, so you can see it later">
        <Field label="Reason (optional)">
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Budget already committed to the launch campaign"
          />
        </Field>
      </Card>

      <Card title="Already decided" subtitle="A record of what was approved and why" flush>
        {decided.length === 0 ? <EmptyState message="No decisions recorded yet." /> : null}
        {decided.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Status</th>
                <th>Reason</th>
                <th>Decided</th>
              </tr>
            </thead>
            <tbody>
              {decided.map((approval) => (
                <tr key={approval.id}>
                  <td>{approval.kind}</td>
                  <td>
                    <Badge tone={approval.status === "approved" ? "ok" : "bad"}>{approval.status}</Badge>
                  </td>
                  <td className="muted">{approval.reason ?? "—"}</td>
                  <td className="muted mono">
                    {approval.decided_at ? new Date(approval.decided_at).toLocaleString() : "—"}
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
