import { useApi } from "../hooks/useApi";
import type { AgentCatalog, SiteChannelsResponse } from "../lib/types";
import { Badge, EmptyState, ErrorNotice, LoadingState } from "../components/ui";
import { useSiteText } from "./content";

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
  const text = useSiteText();

  return (
    <section className="section section--ruled" id="agents">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">{text("registry.eyebrow")}</span>
          <h2 className="section__title">{text("registry.title")}</h2>
        </div>
        <p className="section__lede">{text("registry.lede")}</p>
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
                {agent.tools.length > 0 ? agent.tools.join(" · ") : "writes and reports only"}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function IntegrationWall(): JSX.Element {
  const channels = useApi<SiteChannelsResponse>("/v1/site/channels");
  const text = useSiteText();

  return (
    <section className="section section--ruled" id="integrations">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">{text("channels.eyebrow")}</span>
          <h2 className="section__title">{text("channels.title")}</h2>
        </div>
        <p className="section__lede">{text("channels.lede")}</p>
      </div>

      {channels.loading ? <LoadingState label="Loading the channels you can connect" /> : null}
      {channels.error ? <ErrorNotice message={channels.error} /> : null}
      {channels.data && channels.data.channels.length === 0 ? (
        <EmptyState message="New channels are being switched on. Check back soon." />
      ) : null}

      {channels.data ? (
        <div className="integrations reveal">
          {channels.data.channels.map((channel) => (
            <article className="integration" key={channel.id}>
              <div className="integration__head">
                <span className="integration__name">{channel.label}</span>
                <Badge tone="accent">{channel.canPublish ? "post and publish" : "ads and results"}</Badge>
              </div>
              <div className="integration__platforms">{channel.blurb}</div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
