import { useApi } from "../hooks/useApi";
import { navigate } from "../hooks/useHashPath";
import { getConfig, isAuthConfigured } from "../lib/config";
import type {
  AgentCatalog,
  HealthResponse,
  IntegrationCatalog,
  ReadyResponse,
  WorkflowCatalog,
} from "../lib/types";
import { StatusDot } from "../components/ui";
import { ArrowIcon } from "../components/icons";

function checkState(ok: boolean | undefined): "ok" | "warn" | "bad" | "idle" {
  if (ok === undefined) return "idle";
  return ok ? "ok" : "bad";
}

export function Hero(): JSX.Element {
  const health = useApi<HealthResponse>("/health");
  const ready = useApi<ReadyResponse>("/ready");
  const agents = useApi<AgentCatalog>("/v1/agents");
  const providers = useApi<IntegrationCatalog>("/v1/integrations/catalog");
  const workflows = useApi<WorkflowCatalog>("/v1/workflows");

  const scrollTo = (id: string): void => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">AI agents that run your ads</span>
          <h1 className="hero__title">
            Your ads run themselves. <em>You approve what matters.</em>
          </h1>
          <p className="hero__lede">
            Connect the accounts you already use. Tell the agents what you want. They research
            your market, write your posts, run your campaigns across Google, Meta, TikTok,
            LinkedIn, Pinterest, Reddit, Snapchat, YouTube and WhatsApp — and ask you before
            anything goes live or spends money.
          </p>
          <div className="hero__actions">
            <button type="button" className="btn btn--accent" onClick={() => navigate("/console/overview")}>
              Start free <ArrowIcon />
            </button>
            <button type="button" className="btn" onClick={() => scrollTo("how-it-works")}>
              See how it works
            </button>
          </div>
          <p className="hero__note">
            Nothing changes in your accounts until you approve it. Media spend always goes
            straight from your accounts to the platforms.
          </p>
        </div>

        <div className="panel-card">
          <div className="panel-card__head">
            <h2>Everything is running</h2>
            <span className="muted mono">{health.data?.environment ?? "—"}</span>
          </div>
          <div className="panel-card__body">
            <div className="status-list">
              <div className="status-row">
                <StatusDot state={checkState(health.data?.status === "ok")} />
                <span className="status-row__label">Your agents</span>
                <span className="status-row__value">
                  {health.loading ? "checking" : (health.data?.status ?? "unreachable")}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.database?.ok)} />
                <span className="status-row__label">Your records</span>
                <span className="status-row__value">
                  {ready.data?.checks.database ? (ready.data.checks.database.ok ? "ready" : "down") : "unknown"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.n8n?.ok)} />
                <span className="status-row__label">Scheduled work</span>
                <span className="status-row__value">
                  {ready.data?.checks.n8n ? (ready.data.checks.n8n.ok ? "ready" : "down") : "unknown"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={isAuthConfigured() ? "ok" : "warn"} />
                <span className="status-row__label">Sign-in</span>
                <span className="status-row__value">
                  {isAuthConfigured() ? "connected" : "not configured"}
                </span>
              </div>
            </div>
          </div>
          <div className="panel-card__foot">
            <span>uptime {health.data ? `${Math.floor(health.data.uptimeSeconds / 60)}m` : "—"}</span>
            <span>{getConfig().apiBaseUrl}</span>
          </div>
        </div>
      </section>

      <section className="strip" aria-label="What is ready today">
        <div className="strip__inner">
          <div className="strip__cell">
            <div className="strip__value">{agents.data?.agents.length ?? "—"}</div>
            <div className="strip__label">Agents on your team</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">{providers.data?.providers.length ?? "—"}</div>
            <div className="strip__label">Channels you can connect</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">{workflows.data?.workflows.length ?? "—"}</div>
            <div className="strip__label">Routines that run on their own</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">0</div>
            <div className="strip__label">Percent of your budget taken by us</div>
          </div>
        </div>
      </section>
    </>
  );
}
