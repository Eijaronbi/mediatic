import { useEffect, useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import { Card, ErrorNotice, LoadingState } from "../components/ui";
import { apiRequest } from "../lib/api";
import { SITE_FIELDS, SITE_CONTENT_DEFAULTS } from "../site/content";
import type { SiteContentResponse, SiteConnectorsResponse } from "../lib/types";

type Tab = "website" | "channels";

export function Admin(): JSX.Element {
  const { token, user } = useConsole();
  const [tab, setTab] = useState<Tab>("website");

  if (!user.email) {
    return <ErrorNotice message="Sign in to use the site owner tools." />;
  }

  return (
    <div className="stack" style={{ gap: "24px" }}>
      <div className="row">
        <button
          type="button"
          className="btn btn--small"
          data-active={tab === "website"}
          onClick={() => setTab("website")}
        >
          Website words
        </button>
        <button
          type="button"
          className="btn btn--small"
          data-active={tab === "channels"}
          onClick={() => setTab("channels")}
        >
          Channels
        </button>
      </div>

      {tab === "website" ? <WebsiteEditor token={token} /> : <ChannelManager token={token} />}
    </div>
  );
}

function WebsiteEditor({ token }: { token: string }): JSX.Element {
  const content = useApi<SiteContentResponse>("/v1/site/content", token);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!content.data) return;
    setValues({ ...SITE_CONTENT_DEFAULTS, ...content.data.content });
  }, [content.data]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof SITE_FIELDS>();
    for (const field of SITE_FIELDS) {
      const list = map.get(field.group) ?? [];
      list.push(field);
      map.set(field.group, list);
    }
    return Array.from(map.entries());
  }, []);

  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const payload = await apiRequest<SiteContentResponse>("/v1/site/content", {
        method: "PUT",
        token,
        body: { content: values },
      });
      setValues({ ...SITE_CONTENT_DEFAULTS, ...payload.content });
      setMessage("Saved. The website shows your words straight away.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your changes");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="The words on your website"
      subtitle="Change anything here and it appears on the public site straight away. Leave a field empty to keep the current wording."
    >
      {content.loading ? <LoadingState label="Loading your words" /> : null}
      {error ? <ErrorNotice message={error} /> : null}
      {message ? (
        <div className="notice notice--ok">
          <span>Saved</span>
          <span>{message}</span>
        </div>
      ) : null}

      {!content.loading ? (
        <>
          {groups.map(([group, fields]) => (
            <section className="admin__group" key={group}>
              <h3 className="admin__group-title">{group}</h3>
              {fields.map((field) => (
                <label className="field" key={field.key}>
                  <span>{field.label}</span>
                  {field.multiline ? (
                    <textarea
                      rows={3}
                      value={values[field.key] ?? ""}
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                  ) : (
                    <input
                      type="text"
                      value={values[field.key] ?? ""}
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                  )}
                </label>
              ))}
            </section>
          ))}

          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save the website words"}
          </button>
        </>
      ) : null}
    </Card>
  );
}

function ChannelManager({ token }: { token: string }): JSX.Element {
  const connectors = useApi<SiteConnectorsResponse>("/v1/site/connectors", token);
  const [enabled, setEnabled] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!connectors.data) return;
    setEnabled(connectors.data.enabled.channels);
  }, [connectors.data]);

  const toggle = (channelId: string): void => {
    setEnabled((current) =>
      current.includes(channelId)
        ? current.filter((entry) => entry !== channelId)
        : [...current, channelId],
    );
  };

  const save = async (): Promise<void> => {
    if (!connectors.data) return;

    const providers = Array.from(
      new Set(
        connectors.data.channels
          .filter((channel) => enabled.includes(channel.id))
          .map((channel) => channel.provider),
      ),
    );

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const payload = await apiRequest<SiteConnectorsResponse>("/v1/site/connectors", {
        method: "PUT",
        token,
        body: { providers, channels: enabled },
      });
      setEnabled(payload.enabled.channels);
      setMessage("Saved. Customers now see only the channels you switched on.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your changes");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="The channels customers can connect"
      subtitle="Switch on only what is ready. Customers see these channels and nothing else, so a half-finished integration never reaches them."
    >
      {connectors.loading ? <LoadingState label="Loading your channels" /> : null}
      {error ? <ErrorNotice message={error} /> : null}
      {message ? (
        <div className="notice notice--ok">
          <span>Saved</span>
          <span>{message}</span>
        </div>
      ) : null}

      {connectors.data ? (
        <>
          <ul className="library">
            {connectors.data.channels.map((channel) => (
              <li key={channel.id}>
                <label className="library__toggle">
                  <input
                    type="checkbox"
                    checked={enabled.includes(channel.id)}
                    onChange={() => toggle(channel.id)}
                  />
                  <span className="library__name">{channel.label}</span>
                </label>
                <span className="muted">{channel.blurb}</span>
              </li>
            ))}
          </ul>

          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save the channels"}
          </button>
        </>
      ) : null}
    </Card>
  );
}
