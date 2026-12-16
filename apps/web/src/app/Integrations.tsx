import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useHashPath } from "../hooks/useHashPath";
import { useConsole } from "./context";
import type {
  ChannelDescriptor,
  IntegrationCatalog,
  IntegrationConnection,
  SiteChannelsResponse,
} from "../lib/types";
import { Badge, Card, EmptyState, ErrorNotice, Field, LoadingState } from "../components/ui";
import { capabilityName, providerName, statusName, timeAgo } from "../lib/labels";

interface ConnectResponse {
  provider: string;
  platform: string;
  status: string;
  connectionId: string;
  authorizationUrl: string | null;
  expiresInSeconds: number | null;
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

const CALLBACK_ERRORS: Record<string, string> = {
  unknown_state: "That sign-in did not match a connection. Please start again.",
  state_expired: "That sign-in took too long. Please start again.",
  missing_code: "The channel did not send the sign-in back. Please start again.",
  token_exchange_failed: "The channel refused the sign-in. Please try again in a moment.",
};

function callbackErrorMessage(code: string): string {
  return CALLBACK_ERRORS[code] ?? "The sign-in did not finish. Please try again.";
}

export function Integrations(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;

  const catalog = useApi<IntegrationCatalog>("/v1/integrations/catalog", token);
  const offered = useApi<SiteChannelsResponse>("/v1/site/channels", token);
  const connections = useApi<{ connections: IntegrationConnection[] }>(
    tenantId ? `/v1/tenants/${tenantId}/integrations` : null,
    token,
  );

  const path = useHashPath();
  const query = useMemo(() => new URLSearchParams(path.split("?")[1] ?? ""), [path]);
  const connectedProvider = query.get("connected");
  const callbackError = query.get("error");

  const [notice, setNotice] = useState<Notice | null>(null);
  const [authorizationLink, setAuthorizationLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [actionNotices, setActionNotices] = useState<Record<string, Notice>>({});
  const [busyAction, setBusyAction] = useState<{
    id: string;
    action: "verify" | "refresh" | "disconnect";
  } | null>(null);
  const [manualProvider, setManualProvider] = useState("");
  const [manualAccount, setManualAccount] = useState("");
  const [manualKey, setManualKey] = useState("");

  const providers = catalog.data?.providers ?? [];

  const groups = useMemo(() => {
    const map = new Map<string, ChannelDescriptor[]>();
    for (const channel of offered.data?.channels ?? []) {
      const list = map.get(channel.provider) ?? [];
      list.push(channel);
      map.set(channel.provider, list);
    }
    return Array.from(map.entries());
  }, [offered.data]);

  const callbackNotice: Notice | null = connectedProvider
    ? { tone: "ok", label: "Connected", message: "Your account is connected." }
    : callbackError
      ? { tone: "bad", label: "That did not work", message: callbackErrorMessage(callbackError) }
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

  const connect = async (provider: string, channels: ChannelDescriptor[]): Promise<void> => {
    if (!tenantId) return;

    const entry = providers.find((item) => item.provider === provider);
    if (!entry) return;

    if (entry.authStrategy === "oauth2_authorization_code" && !entry.configured) {
      setError(`${providerName(provider)} is not ready yet. Please try again later.`);
      return;
    }

    setBusyProvider(provider);
    setError(null);
    setNotice(null);
    setAuthorizationLink(null);

    const popup =
      entry.authStrategy === "oauth2_authorization_code" ? window.open("about:blank", "_blank") : null;
    if (popup) popup.opener = null;

    try {
      const response = await apiRequest<ConnectResponse>(`/v1/tenants/${tenantId}/integrations`, {
        method: "POST",
        token,
        body: {
          provider,
          platform: channels[0]?.platform ?? provider,
          connectionId: channels.map((channel) => channel.label).join(" and "),
        },
      });

      if (response.authorizationUrl) {
        if (popup && !popup.closed) {
          popup.location.href = response.authorizationUrl;
        } else {
          setAuthorizationLink(response.authorizationUrl);
        }
        setNotice({
          tone: "ok",
          label: "Sign-in opened",
          message:
            "Approve access in the window that opened. This page updates when you come back.",
        });
        connections.reload();
        return;
      }

      setNotice({
        tone: "ok",
        label: "Started",
        message: "Follow the steps the channel gave you, then come back.",
      });
      connections.reload();
    } catch (cause) {
      if (popup) popup.close();
      setError(cause instanceof Error ? cause.message : "Could not start the connection");
    } finally {
      setBusyProvider(null);
    }
  };

  const connectWithKey = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || !manualProvider) return;

    setBusyProvider(manualProvider);
    setError(null);
    setNotice(null);

    try {
      const response = await apiRequest<ConnectResponse>(`/v1/tenants/${tenantId}/integrations`, {
        method: "POST",
        token,
        body: {
          provider: manualProvider,
          platform: manualProvider,
          connectionId: manualAccount.trim() || manualProvider,
        },
      });

      await apiRequest(`/v1/tenants/${tenantId}/integrations/${response.connectionId}/token`, {
        method: "POST",
        token,
        body: { token: manualKey.trim() },
      });

      setManualKey("");
      setManualAccount("");
      setNotice({ tone: "ok", label: "Connected", message: "This channel is ready to use." });
      connections.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect this channel");
    } finally {
      setBusyProvider(null);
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
        [connection.id]: {
          tone: "ok",
          label: "Checked",
          message: response.account || "Everything is working.",
        },
      }));
      connections.reload();
    } catch (cause) {
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "bad",
          label: "Check failed",
          message: cause instanceof Error ? cause.message : "We could not reach the channel.",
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
      await apiRequest<RefreshResponse>(
        `/v1/tenants/${tenantId}/integrations/${connection.id}/refresh`,
        { method: "POST", token },
      );
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "ok",
          label: "Renewed",
          message: "The access to your account is fresh again.",
        },
      }));
      connections.reload();
    } catch (cause) {
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "bad",
          label: "Could not renew",
          message: cause instanceof Error ? cause.message : "We could not renew the access.",
        },
      }));
    } finally {
      setBusyAction(null);
    }
  };

  /**
   * Removes the connection.
   *
   * The stored access token goes with it, so the agents cannot reach the
   * account from that moment on.
   */
  const runDisconnect = async (connection: IntegrationConnection): Promise<void> => {
    if (!tenantId) return;

    setBusyAction({ id: connection.id, action: "disconnect" });
    clearActionNotice(connection.id);

    try {
      await apiRequest(`/v1/tenants/${tenantId}/integrations/${connection.id}`, {
        method: "DELETE",
        token,
      });
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "ok",
          label: "Disconnected",
          message: "We deleted the access we held. Your content on the channel stays there.",
        },
      }));
      connections.reload();
    } catch (cause) {
      setActionNotices((current) => ({
        ...current,
        [connection.id]: {
          tone: "bad",
          label: "Could not disconnect",
          message: cause instanceof Error ? cause.message : "We could not remove this connection.",
        },
      }));
    } finally {
      setBusyAction(null);
    }
  };

  const keyProviders = providers.filter((entry) => entry.authStrategy === "api_key");

  return (
    <div className="stack" style={{ gap: "24px" }}>
      {callbackNotice ? (
        <div className={`notice notice--${callbackNotice.tone}`}>
          <span>{callbackNotice.label}</span>
          <span>{callbackNotice.message}</span>
        </div>
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}
      {notice ? (
        <div className={`notice notice--${notice.tone}`}>
          <span>{notice.label}</span>
          <span>{notice.message}</span>
        </div>
      ) : null}
      {authorizationLink ? (
        <div className="notice notice--warn">
          <span>The sign-in window was blocked</span>
          <span>
            Your browser stopped the new window.{" "}
            <a
              href={authorizationLink}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--accent)", textDecoration: "underline", overflowWrap: "anywhere" }}
            >
              Open the sign-in page
            </a>
          </span>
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
                      <strong>{connection.authorized_account_name ?? providerName(connection.provider)}</strong>
                      <div className="muted">{providerName(connection.provider)}</div>
                    </td>
                    <td className="muted">
                      {connection.display_name ?? connection.external_account_id ?? "—"}
                    </td>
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
                            {refreshing ? "Renewing…" : "Renew access"}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busyAction !== null}
                          onClick={() => void runDisconnect(connection)}
                        >
                          {busyAction?.id === connection.id &&
                          busyAction.action === "disconnect"
                            ? "Disconnecting…"
                            : "Disconnect"}
                        </button>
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

      <Card
        title="Channels you can add"
        subtitle="Pick the accounts you already use. You sign in with the channel once, and we keep the access safe."
      >
        {offered.loading ? <LoadingState label="Loading your channels" /> : null}
        {offered.error ? <ErrorNotice message={offered.error} /> : null}
        {offered.data && offered.data.channels.length === 0 ? (
          <EmptyState message="New channels are being switched on. Check back soon." />
        ) : null}

        <div className="channel-grid">
          {groups.map(([provider, channels]) => {
            const entry = providers.find((item) => item.provider === provider);
            const ready = entry?.configured === true;
            const connected = (connections.data?.connections ?? []).some(
              (connection) => connection.provider === provider && connection.status === "connected",
            );

            return (
              <article className="channel-card" key={provider}>
                <h3 className="channel-card__title">
                  {channels.map((channel) => channel.label).join(" and ")}
                </h3>
                <p className="muted">{channels.map((channel) => channel.blurb).join(" ")}</p>
                {entry ? (
                  <p className="muted">
                    Your team can {entry.capabilities.slice(0, 4).map((capability) => capabilityName(capability.name)).join(", ").toLowerCase()}.
                  </p>
                ) : null}
                {connected ? (
                  <Badge tone="ok">Connected</Badge>
                ) : ready ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={busyProvider !== null}
                    onClick={() => void connect(provider, channels)}
                  >
                    {busyProvider === provider ? "Opening…" : `Connect ${channels.map((channel) => channel.label).join(" and ")}`}
                  </button>
                ) : (
                  <Badge tone="warn">Not ready yet</Badge>
                )}
              </article>
            );
          })}
        </div>
      </Card>

      {keyProviders.length > 0 ? (
        <Card
          title="Connect a partner service"
          subtitle="Only if the channel above cannot be signed in with one click."
        >
          <form className="stack" onSubmit={(event) => void connectWithKey(event)}>
            <Field label="Which service">
              <select value={manualProvider} onChange={(event) => setManualProvider(event.target.value)}>
                <option value="">Choose a service</option>
                {keyProviders.map((entry) => (
                  <option key={entry.provider} value={entry.provider}>
                    {providerName(entry.provider)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Your account name">
              <input
                required
                value={manualAccount}
                onChange={(event) => setManualAccount(event.target.value)}
                placeholder="the name of your account"
              />
            </Field>
            <Field label="The key the service gave you">
              <input
                required
                type="password"
                value={manualKey}
                onChange={(event) => setManualKey(event.target.value)}
                placeholder="paste the key here"
              />
            </Field>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={!manualProvider || busyProvider !== null}
            >
              {busyProvider !== null ? "Connecting…" : "Connect"}
            </button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
