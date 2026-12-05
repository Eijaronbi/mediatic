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

export function AgentRoster(): JSX.Element {
  const catalog = useApi<AgentCatalog>("/v1/agents");

  return (
    <section className="section section--ruled" id="agents">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">The agent registry</span>
          <h2 className="section__title">
            A roster with declared tools, not a black box with a chat box.
          </h2>
        </div>
        <p className="section__lede">
          Each agent has a role, a default model, and an explicit list of tools it may request.
          The executor filters that list against the tenant policy before anything runs, so
          capability is a configuration decision rather than a prompt decision.
        </p>
      </div>

      {catalog.loading ? <LoadingState label="Reading the agent registry" /> : null}
      {catalog.error ? <ErrorNotice message={catalog.error} /> : null}
      {catalog.data && catalog.data.agents.length === 0 ? (
        <EmptyState message="No agents are registered yet." />
      ) : null}

      {catalog.data ? (
        <div className="roster reveal">
          {catalog.data.agents.map((agent) => (
            <article className="roster__row" key={agent.key}>
              <div>
                <div className="roster__name">{agent.name}</div>
                <div className="roster__kind">{agent.kind}</div>
              </div>
              <div>
                <Badge tone={agent.requiresApproval ? "warn" : "neutral"}>
                  {agent.requiresApproval ? "approval" : "autonomous"}
                </Badge>
              </div>
              <div className="roster__tools">{agent.tools.length > 0 ? agent.tools.join(" · ") : "no tools"}</div>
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
          <span className="eyebrow">Channel coverage</span>
          <h2 className="section__title">
            Direct platform APIs first. Aggregators only where they add reach.
          </h2>
        </div>
        <p className="section__lede">
          Every provider declares the platforms it speaks to and the capabilities it exposes.
          Direct integrations are the primary path because they keep the tenant's own
          credentials, permissions and rate limits; a unified provider is a fallback, never
          the default.
        </p>
      </div>

      {catalog.loading ? <LoadingState label="Reading the provider registry" /> : null}
      {catalog.error ? <ErrorNotice message={catalog.error} /> : null}

      {catalog.data ? (
        <div className="integrations reveal">
          {catalog.data.providers.map((provider) => (
            <article className="integration" key={provider.provider}>
              <div className="integration__head">
                <span className="integration__name">{provider.displayName}</span>
                <Badge tone={tierTone(provider.tier)}>{provider.tier}</Badge>
              </div>
              <div className="integration__platforms">{provider.platforms.join(" · ")}</div>
              <div className="row">
                <Badge tone={verificationTone(provider.verificationStatus)}>
                  {provider.verificationStatus}
                </Badge>
                <span className="faint mono">
                  {provider.capabilities.length} capabilities
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
