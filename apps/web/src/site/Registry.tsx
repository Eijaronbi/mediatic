import { useApi } from "../hooks/useApi";
import type { AgentCatalog, IntegrationCatalog } from "../lib/types";
import { Badge, EmptyState, ErrorNotice, LoadingState } from "../components/ui";

function tierTone(tier: string): "accent" | "info" | "neutral" {
  if (tier === "direct") return "accent";
  if (tier === "aggregator") return "info";
  return "neutral";
}

function verificationTone(status: string): "ok" | "warn" {
  return status === "verified" ? "ok" : "warn";
}

function statusTone(status: string): "ok" | "warn" | "neutral" {
  if (status === "production") return "ok";
  if (status === "foundation") return "warn";
  return "neutral";
}

const ROLE_BY_KIND: Record<string, string> = {
  strategist: "Plans the campaigns and keeps everything pointed at one goal",
  researcher: "Learns your market, your customers and your competitors",
  copywriter: "Writes your posts, captions and ad copy in your voice",
  designer: "Turns a brief into images, carousels and video",
  publisher: "Posts and schedules your content on the connected channels",
  media_buyer: "Builds and runs your campaigns inside your budget",
  analyst: "Reads the numbers and explains what they mean",
  optimizer: "Improves what is already running, within your guardrails",
};

export function AgentRoster(): JSX.Element {
  const catalog = useApi<AgentCatalog>("/v1/agents");

  return (
    <section className="section section--ruled" id="agents">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Your team</span>
          <h2 className="section__title">
            Specialists, not a black box with a chat window.
          </h2>
        </div>
        <p className="section__lede">
          Each agent has one job, a clear list of what it may do, and its own instructions that
          you can rewrite in the console. When an agent needs something outside its job, it asks
          for a decision instead of guessing.
        </p>
      </div>

      {catalog.loading ? <LoadingState label="Loading your team" /> : null}
      {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
      {catalog.data && catalog.data.agents.length === 0 ? (
        <EmptyState message="Your team is being set up." />
      ) : null}

      {catalog.data ? (
        <div className="roster reveal">
          {catalog.data.agents.map((agent) => (
            <article className="roster__row" key={agent.key}>
              <div>
                <div className="roster__name">{agent.name}</div>
                <div className="roster__kind">
                  {ROLE_BY_KIND[agent.kind] ?? agent.kind}
                </div>
              </div>
              <div>
                <Badge tone={agent.requiresApproval ? "warn" : "neutral"}>
                  {agent.requiresApproval ? "asks you first" : "runs on its own"}
                </Badge>
              </div>
              <div className="roster__tools">
                {agent.tools.length > 0 ? agent.tools.join(" · ") : "no tools"}
              </div>
              <div>
                <Badge tone={statusTone(agent.implementationStatus)}>{agent.implementationStatus}</Badge>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function IntegrationWall(): JSX.Element {
  const catalog = useApi<IntegrationCatalog>("/v1/integrations/catalog");

  return (
    <section className="section section--ruled" id="integrations">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Channels</span>
          <h2 className="section__title">
            Connect the channels you already advertise on.
          </h2>
        </div>
        <p className="section__lede">
          We talk to each platform directly, so your campaigns, your permissions and your
          billing stay exactly where they are. Where a channel is only reachable through an
          aggregator, we say so plainly instead of pretending it is native.
        </p>
      </div>

      {catalog.loading ? <LoadingState label="Loading the channels you can connect" /> : null}
      {catalog.error ? <ErrorNotice message={catalog.error} /> : null}

      {catalog.data ? (
        <div className="integrations reveal">
          {catalog.data.providers.map((provider) => (
            <article className="integration" key={provider.provider}>
              <div className="integration__head">
                <span className="integration__name">{provider.displayName}</span>
                <Badge tone={tierTone(provider.tier)}>
                  {provider.tier === "direct" ? "direct" : provider.tier}
                </Badge>
              </div>
              <div className="integration__platforms">{provider.platforms.join(" · ")}</div>
              <div className="row">
                <Badge tone={verificationTone(provider.verificationStatus)}>
                  {provider.verificationStatus === "verified"
                    ? "ready to use"
                    : "needs your API keys"}
                </Badge>
                <span className="faint mono">
                  {provider.capabilities.length} things it can do
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
