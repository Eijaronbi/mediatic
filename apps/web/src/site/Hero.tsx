import { useApi } from "../hooks/useApi";
import { navigate } from "../hooks/useHashPath";
import { isAuthConfigured } from "../lib/config";
import type {
  AgentCatalog,
  HealthResponse,
  ReadyResponse,
  SiteChannelsResponse,
  WorkflowCatalog,
} from "../lib/types";
import { StatusDot } from "../components/ui";
import { ArrowIcon } from "../components/icons";
import { useSiteText } from "./content";

function checkState(ok: boolean | undefined): "ok" | "warn" | "bad" | "idle" {
  if (ok === undefined) return "idle";
  return ok ? "ok" : "bad";
}

/**
 * Splits a headline so the second half can carry the emphasis.
 *
 * The owner writes one line. The first sentence stays plain and everything
 * after it is highlighted, which keeps the page readable whatever they write.
 */
function headlineParts(title: string): { first: string; rest: string } {
  const cut = title.indexOf(". ");
  if (cut === -1) return { first: title, rest: "" };
  return { first: title.slice(0, cut + 1), rest: title.slice(cut + 2) };
}

export function Hero(): JSX.Element {
  const text = useSiteText();
  const health = useApi<HealthResponse>("/health");
  const ready = useApi<ReadyResponse>("/ready");
  const agents = useApi<AgentCatalog>("/v1/agents");
  const channels = useApi<SiteChannelsResponse>("/v1/site/channels");
  const workflows = useApi<WorkflowCatalog>("/v1/workflows");

  const headline = headlineParts(text("hero.title"));

  const scrollTo = (id: string): void => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">{text("hero.eyebrow")}</span>
          <h1 className="hero__title">
            {headline.first} {headline.rest ? <em>{headline.rest}</em> : null}
          </h1>
          <p className="hero__lede">{text("hero.lede")}</p>
          <div className="hero__actions">
            <button
              type="button"
              className="btn btn--accent"
              onClick={() => navigate("/console/overview")}
            >
              {text("hero.ctaPrimary")} <ArrowIcon />
            </button>
            <button type="button" className="btn" onClick={() => scrollTo("how-it-works")}>
              {text("hero.ctaSecondary")}
            </button>
          </div>
          <p className="hero__note">{text("hero.note")}</p>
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
                  {health.loading ? "Checking" : health.data?.status === "ok" ? "Working" : "Not working"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.database?.ok)} />
                <span className="status-row__label">Your records</span>
                <span className="status-row__value">
                  {ready.data?.checks.database
                    ? ready.data.checks.database.ok
                      ? "Working"
                      : "Not working"
                    : "Not known yet"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={checkState(ready.data?.checks.n8n?.ok)} />
                <span className="status-row__label">Scheduled work</span>
                <span className="status-row__value">
                  {ready.data?.checks.n8n
                    ? ready.data.checks.n8n.ok
                      ? "Working"
                      : "Not working"
                    : "Not known yet"}
                </span>
              </div>
              <div className="status-row">
                <StatusDot state={isAuthConfigured() ? "ok" : "warn"} />
                <span className="status-row__label">Sign-in</span>
                <span className="status-row__value">
                  {isAuthConfigured() ? "Ready to go" : "Not set up yet"}
                </span>
              </div>
            </div>
          </div>
          <div className="panel-card__foot">
            <span>
              {health.data ? `Running for ${Math.floor(health.data.uptimeSeconds / 60)} minutes` : "—"}
            </span>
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
            <div className="strip__value">{channels.data?.channels.length ?? "—"}</div>
            <div className="strip__label">Channels you can connect</div>
          </div>
          <div className="strip__cell strip__cell--wide">
            <div className="strip__value">{workflows.data?.workflows.length ?? "—"}</div>
            <div className="strip__label">Routines that run on their own</div>
          </div>
        </div>
      </section>
    </>
  );
}
