import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useHashPath } from "../hooks/useHashPath";
import { useConsole } from "./context";
import type { IntegrationCatalog, IntegrationConnection } from "../lib/types";
import { Badge, Card, EmptyState, ErrorNotice, Field, LoadingState } from "../components/ui";
import { channelName, statusName, timeAgo } from "../lib/labels";

interface ConnectResponse {
  provider: string;
  platform: string;
  status: string;
  connectionId: string;
  authorizationUrl: string;
  expiresInSeconds: number;
  message: string;
}

interface VerifyResponse {
  provider: string;
  status: string;
  verified: boolean;
  account: string;
}

interface RefreshResponse {
  provider: string;
  status: string;
  refreshed: boolean;
}

interface Notice {
  tone: "ok" | "bad";
  label: string;
  message: string;
}

interface FormNotice {
  label: string;
  message: string;
}

const CALLBACK_ERRORS: Record<string, string> = {
  unknown_state: "The authorization request no longer matches a connection. Start the connection again.",
  state_expired: "The authorization request expired before it was approved. Start the connection again.",
  missing_code: "The provider returned no authorization code. Start the connection again.",
  token_exchange_failed:
    "The provider rejected the token exchange. Check the deployment credentials and try again.",
};

function callbackErrorMessage(code: string): string {
  return CALLBACK_ERRORS[code] ?? code;
}

export function Integrations(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;

  const catalog = useApi<IntegrationCatalog>("/v1/integrations/catalog", token);
  const connections = useApi<{ connections: IntegrationConnection[] }>(
    tenantId ? `/v1/tenants/${tenantId}/integrations` : null,
    token,
  );

  const path = useHashPath();
  const query = useMemo(() => new URLSearchParams(path.split("?")[1] ?? ""), [path]);
  const connectedProvider = query.get("connected");
  const callbackError = query.get("error");

  const [provider, setProvider] = useState("");
  const [platform, setPlatform] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [authorizationLink, setAuthorizationLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionNotices, setActionNotices] = useState<Record<string, Notice>>({});
  const [busyAction, setBusyAction] = useState<{ id: string; action: "verify" | "refresh" } | null>(
    null,
  );

  const providers = catalog.data?.providers ?? [];
  const selectedProvider = providers.find((entry) => entry.provider === provider) ?? null;
  const needsDeploymentCredentials = selectedProvider?.authStrategy === "oauth2_authorization_code";

  const callbackNotice: Notice | null = connectedProvider
    ? { tone: "ok", label: "Connected", message: connectedProvider }
    : callbackError
      ? { tone: "bad", label: "Authorization failed", message: callbackErrorMessage(callbackError) }
      : null;

  useEffect(() => {
    if (!connectedProvider && !callbackError) return;
    connections.reload();
  }, [connectedProvider, callbackError, connections.reload]);

  const clearActionNotice = (connectionId: string): void => {
    setActionNotices((current) => {
      if (!(connectionId in current)) return current;
      const next = { ...current };
      delete next[connectionId];
      return next;
    });
  };

  const selectProvider = (nextProvider: string): void => {
    setProvider(nextProvider);
    const entry = providers.find((item) => item.provider === nextProvider);
    setPlatform(entry?.platforms[0] ?? "");
    setNotice(null);
    setError(null);
    setAuthorizationLink(null);
  };

  const connect = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || !selectedProvider) return;

    const targetPlatform = platform || selectedProvider.platforms[0] || "meta";

    if (needsDeploymentCredentials && !selectedProvider.configured) {
      setError(`${selectedProvider.displayName} is not configured on this deployment.`);
      return;
    }

    if (selectedProvider.authStrategy === "api_key" && accessToken.trim().length === 0) {
      setError("Enter the API key for this provider.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    setAuthorizationLink(null);

    const popup =
      selectedProvider.authStrategy === "oauth2_authorization_code"
        ? window.open("about:blank", "_blank")
        : null;
    if (popup) popup.opener = null;

    try {
      const response = await apiRequest<ConnectResponse>(`/v1/tenants/${tenantId}/integrations`, {
        method: "POST",
        token,
        body: {
          provider: selectedProvider.provider,
          platform: targetPlatform,
          connectionId,
        },
      });

      if (selectedProvider.authStrategy === "oauth2_authorization_code") {
        if (popup && !popup.closed) {
          popup.location.href = response.authorizationUrl;
        } else {
          setAuthorizationLink(response.authorizationUrl);
        }
        setNotice({
          label: "Authorization opened",
          message:
            "Approve access in the provider window. This console refreshes the channel list when you return.",
        });
        connections.reload();
        return;
      }

      if (selectedProvider.authStrategy === "api_key") {
        await apiRequest(`/v1/tenants/${tenantId}/integrations/${response.connectionId}/token`, {
          method: "POST",
          token,
          body: { token: accessToken.trim() },
        });
        setAccessToken("");
        setNotice({
          label: "Token stored",
          message: `${response.provider} is connected for ${targetPlatform}.`,
        });
        connections.reload();
        return;
      }

      setNotice({ label: "Connection started", message: response.message });
      connections.reload();
    } catch (cause) {
      if (popup) popup.close();
      setError(cause instanceof Error ? cause.message : "Could not start the connection");
    } finally {
      setBusy(false);
    }
  };

  const runVerify = async (connection: IntegrationConnection): Promise<void> => {
    if (!tenantId) return;

    setBusyAction({ id: connection.id, action: "verify" });
    clearActionNotice(connection.id);

    try {
      const response = await apiRequest<VerifyResponse>(
        `/v1/tenants/${tenantId}/integrations/${connection.id}/verify`,
        { method: "POST", token },
      );
      setActionNotices((current) => ({
        ...current,
        [connection.id]: { tone: "ok", label: "Checked", message: response.account },
      }));
      connections.reload();
    } catch (cause) {
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "bad",
          label: "Check failed",
          message:
            cause instanceof Error
              ? cause.message
              : "The provider rejected the stored credentials",
        },
      }));
    } finally {
      setBusyAction(null);
    }
  };

  const runRefresh = async (connection: IntegrationConnection): Promise<void> => {
    if (!tenantId) return;

    setBusyAction({ id: connection.id, action: "refresh" });
    clearActionNotice(connection.id);

    try {
      const response = await apiRequest<RefreshResponse>(
        `/v1/tenants/${tenantId}/integrations/${connection.id}/refresh`,
        { method: "POST", token },
      );
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "ok",
          label: "Refreshed",
          message: `${response.provider} token renewed`,
        },
      }));
      connections.reload();
    } catch (cause) {
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "bad",
          label: "Refresh failed",
          message: cause instanceof Error ? cause.message : "Could not refresh the token",
        },
      }));
    } finally {
      setBusyAction(null);
    }
  };

  const missingEnv = selectedProvider?.missingEnv ?? [];

  return (
    <div className="split">
      <div className="stack">
        {callbackNotice ? (
          <div className={`notice notice--${callbackNotice.tone}`}>
            <span>{callbackNotice.label}</span>
            <span>{callbackNotice.message}</span>
          </div>
        ) : null}

        <Card
          title="Channels you have connected"
          subtitle="We keep the access details for you. Your browser never sees them."
          flush
        >
          {connections.loading ? <LoadingState /> : null}
          {connections.error ? <ErrorNotice message={connections.error} /> : null}
          {connections.data && connections.data.connections.length === 0 ? (
            <EmptyState message="No channel yet. Connect one below and your team can start working." />
          ) : null}
          {connections.data && connections.data.connections.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Account</th>
                  <th>State</th>
                  <th>Last checked</th>
                  <th>What you can do</th>
                </tr>
              </thead>
              <tbody>
                {connections.data.connections.map((connection) => {
                  const entry = providers.find((item) => item.provider === connection.provider);
                  const refreshable =
                    (connection.status === "connected" || connection.status === "error") &&
                    entry?.authStrategy === "oauth2_authorization_code";
                  const checkable = connection.status === "connected";
                  const actionNotice = actionNotices[connection.id] ?? null;
                  const checking =
                    busyAction !== null &&
                    busyAction.id === connection.id &&
                    busyAction.action === "verify";
                  const refreshing =
                    busyAction !== null &&
                    busyAction.id === connection.id &&
                    busyAction.action === "refresh";

                  return (
                    <tr key={connection.id}>
                      <td>
                        <strong>{connection.display_name ?? channelName(connection.provider)}</strong>
                        <div className="muted">{channelName(connection.provider)}</div>
                        {connection.authorized_account_name ? (
                          <div className="muted">{connection.authorized_account_name}</div>
                        ) : null}
                      </td>
                      <td className="muted">{connection.platform ?? "—"}</td>
                      <td>
                        <Badge
                          tone={
                            connection.status === "connected"
                              ? "ok"
                              : connection.status === "error"
                                ? "bad"
                                : "warn"
                          }
                        >
                          {statusName(connection.status)}
                        </Badge>
                        {connection.last_error ? (
                          <div className="table__error">{connection.last_error}</div>
                        ) : null}
                      </td>
                      <td className="muted">
                        {connection.last_synced_at ? timeAgo(connection.last_synced_at) : "not yet"}
                      </td>
                      <td>
                        <div className="row">
                          {checkable ? (
                            <button
                              type="button"
                              className="btn btn--small"
                              disabled={busyAction !== null}
                              onClick={() => void runVerify(connection)}
                            >
                              {checking ? "Checking…" : "Check it works"}
                            </button>
                          ) : null}
                          {refreshable ? (
                            <button
                              type="button"
                              className="btn btn--small"
                              disabled={busyAction !== null}
                              onClick={() => void runRefresh(connection)}
                            >
                              {refreshing ? "Refreshing…" : "Renew access"}
                            </button>
                          ) : null}
                          {!checkable && !refreshable ? <span className="muted">—</span> : null}
                        </div>
                        {actionNotice ? (
                          <div className={`notice notice--${actionNotice.tone}`}>
                            <span>{actionNotice.label}</span>
                            <span>{actionNotice.message}</span>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </Card>

        <Card title="Channels you can add" subtitle="We talk to each one directly, so your work stays in one place" flush>
          {catalog.loading ? <LoadingState /> : null}
          {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
          {catalog.data ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Access</th>
                  <th>Ready to use</th>
                  <th>Works with</th>
                  <th>Can do</th>
                </tr>
              </thead>
              <tbody>
                {catalog.data.providers.map((entry) => (
                  <tr key={entry.provider}>
                    <td>
                      <strong>{entry.displayName}</strong>
                      <div className="muted mono">{entry.provider}</div>
                    </td>
                    <td>
                      <Badge
                        tone={
                          entry.tier === "direct"
                            ? "accent"
                            : entry.tier === "aggregator"
                              ? "info"
                              : "neutral"
                        }
                      >
                        {entry.tier}
                      </Badge>
                    </td>
                    <td>
                      {entry.configured ? (
                        <Badge tone="ok">ready</Badge>
                      ) : (
                        <>
                          <Badge tone="warn">missing</Badge>
                          <div className="table__tools" style={{ marginTop: "6px" }}>
                            {entry.missingEnv.join(", ") || "provider credentials"}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="muted">{entry.platforms.join(", ")}</td>
                    <td>
                      <span className="table__tools">
                        {entry.capabilities.map((capability) => capability.name).join(", ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </Card>
      </div>

      <Card title="Connect by hand" subtitle="Only if the one-click route does not work for you. We never ask for your password.">
        <form className="stack" onSubmit={(event) => void connect(event)}>
          {error ? <ErrorNotice message={error} /> : null}
          {notice ? (
            <div className="notice notice--ok">
              <span>{notice.label}</span>
              <span>{notice.message}</span>
            </div>
          ) : null}
          {authorizationLink ? (
            <div className="notice notice--warn">
              <span>The sign-in window was blocked</span>
              <span>
                The browser blocked the authorization window.{" "}
                <a
                  href={authorizationLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: "var(--accent)",
                    textDecoration: "underline",
                    overflowWrap: "anywhere",
                  }}
                >
                  {authorizationLink}
                </a>
              </span>
            </div>
          ) : null}
          <Field label="Provider">
            <select value={provider} onChange={(event) => selectProvider(event.target.value)}>
              <option value="">Select a provider</option>
              {providers.map((entry) => (
                <option key={entry.provider} value={entry.provider}>
                  {entry.displayName} · {entry.tier}
                </option>
              ))}
            </select>
          </Field>
          {selectedProvider ? (
            <Field label="Platform">
              <select
                value={platform || selectedProvider.platforms[0] || ""}
                onChange={(event) => setPlatform(event.target.value)}
              >
                {selectedProvider.platforms.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Connection reference">
            <input
              required
              value={connectionId}
              onChange={(event) => setConnectionId(event.target.value)}
              placeholder="your account number"
            />
          </Field>
          {selectedProvider?.authStrategy === "api_key" ? (
            <Field label="API key">
              <input
                required
                type="password"
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder="the API key from the channel"
              />
            </Field>
          ) : null}
          {selectedProvider ? (
            <p className="muted">
              Covers {selectedProvider.platforms.join(", ")} with{" "}
              {selectedProvider.capabilities.length} declared capabilities. Verification status is{" "}
              {selectedProvider.verificationStatus}.
            </p>
          ) : null}
          {selectedProvider ? (
            <div className="faint mono">
              auth · {selectedProvider.authStrategy}
              {selectedProvider.scopes.length > 0
                ? ` · scopes · ${selectedProvider.scopes.join(" ")}`
                : ""}
            </div>
          ) : null}
          {selectedProvider && needsDeploymentCredentials && !selectedProvider.configured ? (
            <div className="notice notice--warn">
              <span>This channel is not set up yet</span>
              <span className="mono">
                {missingEnv.join(", ") || "the provider credentials on this deployment"}
              </span>
            </div>
          ) : null}
          {selectedProvider?.configured && selectedProvider.authStrategy === "oauth2_authorization_code" ? (
            <p className="muted">
              Submitting opens the provider window. The tenant approves access there and this console
              picks the connection up when they return.
            </p>
          ) : null}
          <button
            type="submit"
            className="btn btn--primary"
            disabled={
              !selectedProvider ||
              busy ||
              (selectedProvider.authStrategy === "oauth2_authorization_code" &&
                !selectedProvider.configured)
            }
          >
            {busy ? "Requesting…" : "Start connection"}
          </button>
        </form>
      </Card>
    </div>
  );
}
