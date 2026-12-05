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

  const capabilityCount =
    providers.data?.providers.reduce((total, provider) => total + provider.capabilities.length, 0) ?? 0;

  const scrollTo = (id: string): void => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">AI marketing and advertising operating system</span>
          <h1 className="hero__title">
            Run every channel you advertise on from <em>one governed</em> system.
          </h1>
          <p className="hero__lede">
            mediatic gives a marketing team one place to plan campaigns, write the creative,
            publish to every ad platform, and keep every action inside a policy the business
            actually signed off on.
          </p>
          <div className="hero__actions">
            <button type="button" className="btn btn--accent" onClick={() => navigate("/console/overview")}>
              Open the console <ArrowIcon />
            </button>
            <button type="button" className="btn" onClick={() => scrollTo("agents")}>
              See the agent registry
            </button>
          </div>
          <p className="hero__note">
            Every number below is read live from the running API at {getConfig().apiBaseUrl}
          </p>
        </div>

        <div className="panel-card">
          <div className="panel-card__head">
            <h2>Live service status</h2>
            <span className="muted mono">
              {health.data?.environment ?? "—"}
            </span>
          </div>
          <div className="panel-card__body">
            <div className="status-list">
              <div className="status-row">
                <StatusDot state={checkState(health.data?.status === "ok")} />
                <span className="status-row__label">Core API</span>
                <span className="status-row__value">
                  {health.loading ? "checking" : (health.data?.status ?? "unreachable")}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.database?.ok)} />
                <span className="status-row__label">Database</span>
                <span className="status-row__value">
                  {ready.data?.checks.database ? (ready.data.checks.database.ok ? "ready" : "down") : "unknown"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.n8n?.ok)} />
                <span className="status-row__label">Automation runtime</span>
                <span className="status-row__value">
                  {ready.data?.checks.n8n ? (ready.data.checks.n8n.ok ? "ready" : "down") : "unknown"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={isAuthConfigured() ? "ok" : "warn"} />
                <span className="status-row__label">Identity provider</span>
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

      <section className="strip" aria-label="Registry size">
        <div className="strip__inner">
          <div className="strip__cell">
            <div className="strip__value">{agents.data?.agents.length ?? "—"}</div>
            <div className="strip__label">Registered agents</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">{providers.data?.providers.length ?? "—"}</div>
            <div className="strip__label">Channel providers</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">{capabilityCount || "—"}</div>
            <div className="strip__label">Declared capabilities</div>
          </div>
          <div className="strip__cell">
            <div className="strip__value">{workflows.data?.workflows.length ?? "—"}</div>
            <div className="strip__label">Automation workflows</div>
          </div>
        </div>
      </section>
    </>
  );
}
