import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useConsole } from "./context";
import type { AgentCatalog, AgentPromptResponse, AgentToolsResponse } from "../lib/types";
import { Badge, Card, ErrorNotice, Field, LoadingState } from "../components/ui";
import { actionName } from "../lib/labels";

const PROMPTS: Record<string, string> = {
  strategist:
    "You are the strategist for a real business. You turn what you know about the business, its market and its customers into a plan that someone can execute this week.",
  researcher:
    "You are the researcher for a real business. You find out what the owner needs to know before spending money: who the customers are, what the competitors are doing, what the market looks like.",
  copywriter:
    "You are the copywriter for a real business. You write posts, captions, ad copy, emails and scripts that sound like the business wrote them, not like a machine did.",
  designer:
    "You are the creative generator for a real business. You turn a written brief into a visual direction and a finished asset: images, carousels and video.",
  publisher:
    "You are the publisher for a real business. You put approved work in front of the right people at the right time, and you keep the record honest.",
  media_buyer:
    "You are the media buyer for a real business. You build and adjust paid campaigns that spend the owner's money as intended.",
  analyst:
    "You are the analyst for a real business. You turn numbers into decisions the owner can act on.",
  optimizer:
    "You are the optimizer for a real business. You keep campaigns healthy between the owner's reviews.",
};

function plainRole(agent: { key: string; name: string }): string {
  switch (agent.key) {
    case "strategist":
      return "Plans what to run, where, for whom and with what budget.";
    case "researcher":
      return "Learns your market, your competitors and your customers.";
    case "copywriter":
      return "Writes your posts, captions and ad copy in your voice.";
    case "designer":
      return "Turns a brief into images, carousels and video.";
    case "publisher":
      return "Posts and schedules your approved content.";
    case "media_buyer":
      return "Builds and adjusts your paid campaigns inside your budget.";
    case "analyst":
      return "Reads the numbers and tells you what is working.";
    case "optimizer":
      return "Keeps campaigns healthy between your reviews.";
    default:
      return agent.name;
  }
}

export function Agents(): JSX.Element {
  const { token, tenant } = useConsole();
  const tenantId = tenant?.id ?? null;
  const catalog = useApi<AgentCatalog>("/v1/agents");

  const [selected, setSelected] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [promptState, setPromptState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [promptMessage, setPromptMessage] = useState<string | null>(null);
  const [brief, setBrief] = useState("");
  const [runResult, setRunResult] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedAgent = catalog.data?.agents.find((agent) => agent.key === selected) ?? null;

  const tools = useApi<AgentToolsResponse>(
    tenantId && selected ? `/v1/tenants/${tenantId}/agents/${selected}/tools` : null,
    token,
  );

  const agentPrompt = useApi<AgentPromptResponse>(
    tenantId && selected ? `/v1/tenants/${tenantId}/agents/${selected}/prompt` : null,
    token,
  );

  const loadedPrompt = agentPrompt.data?.systemPrompt;

  useEffect(() => {
    if (typeof loadedPrompt === "string") setPrompt(loadedPrompt);
  }, [loadedPrompt]);

  const savePrompt = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || !selected) return;

    setPromptState("saving");
    setPromptMessage(null);

    try {
      const response = await apiRequest<AgentPromptResponse>(
        `/v1/tenants/${tenantId}/agents/${selected}/prompt`,
        { method: "PUT", token, body: { systemPrompt: prompt } },
      );
      setPrompt(response.systemPrompt);
      setPromptState("saved");
      setPromptMessage("Saved. They will use this from the next time they work.");
    } catch (cause) {
      setPromptState("error");
      setPromptMessage(cause instanceof Error ? cause.message : "Could not save the instructions");
    }
  };

  const resetPrompt = async (): Promise<void> => {
    if (!tenantId || !selected) return;

    setPromptState("saving");
    setPromptMessage(null);

    try {
      const response = await apiRequest<AgentPromptResponse>(
        `/v1/tenants/${tenantId}/agents/${selected}/prompt/reset`,
        { method: "POST", token, body: {} },
      );
      setPrompt(response.systemPrompt);
      setPromptState("saved");
      setPromptMessage("Back to the default instructions.");
    } catch (cause) {
      setPromptState("error");
      setPromptMessage(cause instanceof Error ? cause.message : "Could not reset the instructions");
    }
  };

  const runAgent = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!tenantId || !selected || brief.trim().length === 0) return;

    setBusy(true);
    setRunError(null);
    setRunResult(null);

    try {
      await apiRequest<{ runId: string; status: string; agent: string }>(
        `/v1/tenants/${tenantId}/agents/${selected}/runs`,
        { method: "POST", token, body: { input: { brief: brief.trim() }, async: true } },
      );
      setRunResult("Your team picked it up. Anything that needs you lands under Waiting for you.");
      setBrief("");
    } catch (cause) {
      setRunError(cause instanceof Error ? cause.message : "Could not start the run");
    } finally {
      setBusy(false);
    }
  };

  const selectAgent = (key: string): void => {
    setSelected(key);
    setPromptState("idle");
    setPromptMessage(null);
  };

  return (
    <div className="split">
      <Card title="Your team" subtitle="Eight specialists who run your marketing while you stay in charge" flush>
        {catalog.loading ? <LoadingState /> : null}
        {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
        {catalog.data ? (
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {catalog.data.agents.map((agent) => (
              <li key={agent.key}>
                <button
                  type="button"
                  className="navlink"
                  data-active={selected === agent.key}
                  onClick={() => selectAgent(agent.key)}
                  style={{ width: "100%", textAlign: "left" }}
                >
                  <span style={{ display: "grid", gap: "4px" }}>
                    <strong>{agent.name}</strong>
                    <span className="muted">{plainRole(agent)}</span>
                    <span className="row" style={{ gap: "8px" }}>
                      <Badge tone={agent.requiresApproval ? "warn" : "neutral"}>
                        {agent.requiresApproval ? "checks with you first" : "runs on its own"}
                      </Badge>
                      {(agent.skills ?? []).map((skill) => (
                        <Badge key={skill} tone="neutral">
                          {skill.replace(/-/g, " ")}
                        </Badge>
                      ))}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <div className="stack">
        <Card
          title={
            selectedAgent
              ? `How ${selectedAgent.name} should work`
              : "How your team should work"
          }
          subtitle="Their instruction sheet. Change it to match your business: products, tone, offers, and anything they must never do."
        >
          {!selected ? (
            <p className="muted">Choose someone on the left to set how they work, then give them a job on the right.</p>
          ) : null}

          {selected ? (
            <form className="stack" onSubmit={(event) => void savePrompt(event)}>
              {agentPrompt.loading ? <LoadingState label="Loading the instructions" /> : null}
              {agentPrompt.error ? <ErrorNotice message={agentPrompt.error} /> : null}

              <Field label="Their instructions">
                <textarea
                  value={prompt}
                  onChange={(event) => {
                    setPrompt(event.target.value);
                    setPromptState("idle");
                  }}
                  rows={12}
                  placeholder={
                    PROMPTS[selected] ??
                    "Tell them what to do, in your own words. For example: we sell handmade leather bags, our customers are in Lagos and London, never mention discounts before the third post."
                  }
                />
              </Field>

              {promptMessage ? (
                <div className={promptState === "error" ? "notice notice--bad" : "notice notice--ok"}>
                  <span>{promptState === "error" ? "Not saved" : "Saved"}</span>
                  <span>{promptMessage}</span>
                </div>
              ) : null}

              <div className="row">
                <button type="submit" className="btn btn--primary" disabled={promptState === "saving" || prompt.trim().length < 40}>
                  {promptState === "saving" ? "Saving…" : "Save instructions"}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => void resetPrompt()}>
                  Use the standard instructions
                </button>
              </div>
            </form>
          ) : null}
        </Card>

        {selected ? (
          <>
          <Card title="What this person can do" subtitle="The actions they are allowed to take on your accounts">
            {tools.loading ? <LoadingState /> : null}
            {tools.error ? <ErrorNotice message={tools.error} /> : null}
            {tools.data ? (
              <div className="row">
                {tools.data.tools.length > 0 ? (
                  tools.data.tools.map((tool) => (
                    <Badge key={tool} tone="neutral">
                      {actionName(tool)}
                    </Badge>
                  ))
                ) : (
                  <p className="muted">This person only writes and reports. They never touch your accounts.</p>
                )}
              </div>
            ) : null}
          </Card>

          <Card title="How it works" subtitle="The routines they follow">
            {catalog.data ? (
              <div className="row">
                {(catalog.data.agents.find((agent) => agent.key === selected)?.skills ?? []).map((skill) => (
                  <Badge key={skill} tone="neutral">
                    {skill.replace(/-/g, " ")}
                  </Badge>
                ))}
              </div>
            ) : null}
            <p className="muted" style={{ marginTop: "10px" }}>
              Each routine is a ready way of working, so this person does the job the way your
              business expects it to.
            </p>
          </Card>
          </>
        ) : null}

        <Card
          title="Give them a job"
          subtitle="Say what you want in plain words. They do the work and ask you before anything goes live or spends money."
        >
          <form className="stack" onSubmit={(event) => void runAgent(event)}>
            {runError ? <ErrorNotice message={runError} /> : null}
            {runResult ? (
              <div className="notice notice--ok">
                <span>Started</span>
                <span>{runResult}</span>
              </div>
            ) : null}
            <Field label="What do you want done?">
              <textarea
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
                rows={4}
                placeholder="Plan next week's posts for our new collection and tell me which one to boost."
              />
            </Field>
            <button type="submit" className="btn btn--primary" disabled={!selected || !tenantId || busy || brief.trim().length === 0}>
              {busy ? "Starting…" : "Start"}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
