import { useState } from "react";
import type { FormEvent } from "react";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import { Card, ErrorNotice, Field, LoadingState } from "../components/ui";
import { apiRequest } from "../lib/api";
import {
  channelName,
  contentFormatName,
  contentStateName,
  pipelineStageName,
  pipelineStateName,
  timeAgo,
} from "../lib/labels";
import type {
  ContentListResponse,
  MediaAssetListResponse,
  PipelineResponse,
  PipelineResult,
} from "../lib/types";

const SUGGESTIONS = [
  "Write three posts for next week about our new collection",
  "Turn our website into a short video that explains what we do",
  "Make a version of this advert video for Instagram",
];

export function Content(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;

  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [objective, setObjective] = useState("awareness");
  const [budget, setBudget] = useState("");
  const [pipeline, setPipeline] = useState<PipelineResult | null>(null);
  const [pipelineBusy, setPipelineBusy] = useState(false);

  const items = useApi<ContentListResponse>(
    tenantId ? `/v1/tenants/${tenantId}/content` : null,
    token,
  );
  const assets = useApi<MediaAssetListResponse>(
    tenantId ? `/v1/tenants/${tenantId}/media/assets` : null,
    token,
  );

  const askForContent = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || brief.trim().length === 0) return;

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      await apiRequest<{ runId: string }>(`/v1/tenants/${tenantId}/agents/copywriter/runs`, {
        method: "POST",
        token,
        body: { input: { brief: brief.trim() }, async: true },
      });
      setMessage("Your team picked it up. It will show up here, and you will be asked before it goes out.");
      setBrief("");
      items.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send your request");
    } finally {
      setBusy(false);
    }
  };

  const startPipeline = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || brief.trim().length === 0) return;

    setPipelineBusy(true);
    setError(null);
    setMessage(null);

    try {
      const response = await apiRequest<PipelineResponse>(`/v1/tenants/${tenantId}/pipelines/ads`, {
        method: "POST",
        token,
        body: {
          brief: brief.trim(),
          objective,
          ...(budget.trim() ? { budgetCap: Number(budget) } : {}),
        },
      });

      setPipeline(response.pipeline);
      setBrief("");
      items.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the campaign");
    } finally {
      setPipelineBusy(false);
    }
  };

  const continuePipeline = async (): Promise<void> => {
    if (!tenantId || !pipeline) return;

    setPipelineBusy(true);
    setError(null);

    try {
      const response = await apiRequest<PipelineResponse>(`/v1/tenants/${tenantId}/pipelines/ads`, {
        method: "POST",
        token,
        body: { pipelineId: pipeline.pipelineId, objective, brief: "" },
      });

      setPipeline(response.pipeline);
      items.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not continue the campaign");
    } finally {
      setPipelineBusy(false);
    }
  };

  const upload = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId) return;

    const input = event.currentTarget.elements.namedItem("file") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      setError("Choose a file first.");
      return;
    }

    setUploading(true);
    setError(null);
    setMessage(null);

    const form = new FormData();
    form.append("file", file);

    try {
      await apiRequest(`/v1/tenants/${tenantId}/media/uploads`, {
        method: "POST",
        token,
        form,
      });
      setMessage(`Your file is in the library. Your team can use it with their next piece of work.`);
      assets.reload();
      if (input) input.value = "";
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload your file");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="stack" style={{ gap: "24px" }}>
      <Card
        title="Start an advertising campaign"
        subtitle="One request, and your team plans it, researches the market, writes the words, makes the pictures and the video. You decide before anything goes out."
      >
        <form className="stack" onSubmit={(event) => void startPipeline(event)}>
          {error ? <ErrorNotice message={error} /> : null}
          <Field label="What is this campaign for?">
            <textarea
              value={brief}
              onChange={(event) => setBrief(event.target.value)}
              rows={3}
              placeholder="Reach new customers in London with a short video about our new collection"
            />
          </Field>
          <div className="row">
            <Field label="What do you want it to do?">
              <select value={objective} onChange={(event) => setObjective(event.target.value)}>
                <option value="awareness">Get people to know us</option>
                <option value="traffic">Bring people to our website</option>
                <option value="engagement">Get people talking about us</option>
                <option value="leads">Get people to contact us</option>
                <option value="sales">Make a sale</option>
              </select>
            </Field>
            <Field label="Budget cap (optional)">
              <input
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
                inputMode="decimal"
                placeholder="200"
              />
            </Field>
          </div>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!tenantId || pipelineBusy || brief.trim().length === 0}
          >
            {pipelineBusy ? "Working…" : "Start the campaign"}
          </button>
        </form>

        {pipeline ? (
          <div className="stack" style={{ marginTop: "18px" }}>
            <div className="row">
              <strong>{pipelineStateName(pipeline.status)}</strong>
              <span className="muted">{pipeline.summary}</span>
            </div>
            <ul className="library">
              {pipeline.stages.map((stage) => (
                <li key={stage.runId}>
                  <span className="library__name">{pipelineStageName(stage.key)}</span>
                  <span className="muted">
                    {stage.status === "awaiting_approval"
                      ? "Waiting for your decision"
                      : stage.status === "succeeded"
                        ? "Done"
                        : stage.status}
                  </span>
                </li>
              ))}
            </ul>
            {pipeline.pendingApprovals.length > 0 ? (
              <p className="muted">
                Waiting for you: {pipeline.pendingApprovals.map((approval) => approval.title).join(", ")}.
              </p>
            ) : null}
            {pipeline.status === "waiting_for_owner" ? (
              <button
                type="button"
                className="btn"
                disabled={pipelineBusy}
                onClick={() => void continuePipeline()}
              >
                {pipelineBusy ? "Checking…" : "I have approved it, carry on"}
              </button>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card
        title="Ask for something new"
        subtitle="Say it in plain words. Your team plans it, writes it, makes the images and videos, and asks you before anything goes out."
      >
        <form className="stack" onSubmit={(event) => void askForContent(event)}>
          {error ? <ErrorNotice message={error} /> : null}
          {message ? (
            <div className="notice notice--ok">
              <span>On it</span>
              <span>{message}</span>
            </div>
          ) : null}
          <Field label="What do you want?">
            <textarea
              value={brief}
              onChange={(event) => setBrief(event.target.value)}
              rows={3}
              placeholder="Three posts for next week about our new collection, and a short video for Instagram"
            />
          </Field>
          <div className="row">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={!tenantId || busy || brief.trim().length === 0}
            >
              {busy ? "Starting…" : "Ask your team"}
            </button>
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="btn btn--small"
                onClick={() => setBrief(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </form>
      </Card>

      <Card
        title="Add your own photos and videos"
        subtitle="Already have images or videos? Add them here and your team will use them with your next piece of work."
      >
        <form className="row" onSubmit={(event) => void upload(event)}>
          <input type="file" name="file" accept="image/*,video/*" />
          <button type="submit" className="btn" disabled={!tenantId || uploading}>
            {uploading ? "Adding…" : "Add file"}
          </button>
        </form>
        {assets.loading ? <LoadingState label="Loading your library" /> : null}
        {assets.data && assets.data.assets.length > 0 ? (
          <ul className="library">
            {assets.data.assets.map((asset) => (
              <li key={asset.id}>
                <span className="library__name">{fileName(asset.storage_path)}</span>
                <span className="muted">
                  {asset.mime_type.startsWith("video") ? "Video" : asset.mime_type.startsWith("image") ? "Image" : "File"}
                  {asset.provider === "customer" ? " · added by you" : " · made by your team"}
                </span>
                <span className="muted">{timeAgo(asset.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card
        title="Everything your team has made"
        subtitle="Newest first. Anything that needs you waits for your approval."
      >
        {items.loading ? <LoadingState label="Loading your content" /> : null}
        {items.error ? <ErrorNotice message={items.error} /> : null}
        {items.data && items.data.items.length === 0 ? (
          <p className="muted">
            Nothing yet. Ask for something above and the first result shows up here.
          </p>
        ) : null}
        {items.data && items.data.items.length > 0 ? (
          <div className="table">
            <div className="table__tools">
              <div className="table__row table__row--head">
                <span>What it is</span>
                <span>Format</span>
                <span>Where it goes</span>
                <span>State</span>
                <span>When</span>
              </div>
              {items.data.items.map((item) => {
                const metadata = (item.metadata ?? {}) as Record<string, unknown>;
                const mediaCount = Array.isArray(metadata.media_asset_ids)
                  ? metadata.media_asset_ids.length
                  : 0;
                const format = contentFormatName(
                  typeof metadata.content_format === "string" ? metadata.content_format : "",
                );

                return (
                  <div className="table__row" key={item.id}>
                    <span>
                      <strong>{item.title || "Untitled"}</strong>
                      {mediaCount > 0 ? <span className="muted"> · {mediaCount} file(s)</span> : null}
                    </span>
                    <span>{format || "Post"}</span>
                    <span>
                      {item.platforms.length > 0
                        ? item.platforms.map((platform) => channelName(platform)).join(", ")
                        : "Not set yet"}
                    </span>
                    <span>{contentStateName(item.status)}</span>
                    <span className="muted">{timeAgo(item.created_at)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function fileName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] ?? path;
}
