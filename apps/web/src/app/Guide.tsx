import { useApi } from "../hooks/useApi";
import { navigate } from "../hooks/useHashPath";
import { useConsole } from "./context";
import { Card, ErrorNotice, LoadingState } from "../components/ui";
import type { Approval, ContentListResponse, IntegrationConnection, TenantResponse } from "../lib/types";

interface GuideStep {
  key: string;
  title: string;
  why: string;
  what: string[];
  where: string;
  whereLabel: string;
  done: boolean;
}

const PLACEHOLDER_NAMES = new Set(["", "default workspace", "my workspace", "new workspace"]);

/**
 * The walkthrough a customer follows.
 *
 * Each step says why it matters, what to do and where to go. The steps that
 * are finished are marked, so a customer always knows what is left.
 */
export function Guide(): JSX.Element {
  const { token, tenant } = useConsole();

  const tenantId = tenant?.id ?? null;
  const business = useApi<TenantResponse>(tenantId ? `/v1/tenants/${tenantId}` : null, token);
  const connections = useApi<{ connections: IntegrationConnection[] }>(
    tenantId ? `/v1/tenants/${tenantId}/integrations` : null,
    token,
  );
  const approvals = useApi<{ approvals: Approval[] }>(
    tenantId ? `/v1/tenants/${tenantId}/approvals` : null,
    token,
  );
  const content = useApi<ContentListResponse>(
    tenantId ? `/v1/tenants/${tenantId}/content` : null,
    token,
  );

  if (!tenantId) {
    return (
      <Card title="Set up your business first" subtitle="Everything else follows from this.">
        <p className="muted">
          Go to the home page and give your business a name. Then come back here for the rest of
          the walkthrough.
        </p>
        <button type="button" className="btn btn--primary" onClick={() => navigate("/console/overview")}>
          Go to the home page
        </button>
      </Card>
    );
  }

  const loading = business.loading || connections.loading || approvals.loading || content.loading;
  const error = business.error ?? connections.error ?? approvals.error ?? content.error;

  const businessName = business.data?.tenant.name ?? tenant?.name ?? "";
  const named = !PLACEHOLDER_NAMES.has(businessName.trim().toLowerCase());
  const connected = (connections.data?.connections.length ?? 0) > 0;
  const wroteSomething = (content.data?.items.length ?? 0) > 0;
  const decided = (approvals.data?.approvals ?? []).some((approval) => approval.status !== "pending");
  const published = (content.data?.items ?? []).some((item) => item.status === "published");

  const steps: GuideStep[] = [
    {
      key: "name",
      title: "Name your business",
      why: "Your team writes in your voice, so it needs to know your business, your customers and what you sell.",
      what: [
        "Give your business the name your customers recognise.",
        "You can change it later from the Business screen.",
      ],
      where: "/console/settings",
      whereLabel: "Open Business",
      done: named,
    },
    {
      key: "instructions",
      title: "Tell your team how you work",
      why: "Your team has an instruction sheet. In your own words, tell them what you sell, who buys it and what they must never do.",
      what: [
        "Open Your team and choose the person you want to brief.",
        "Write two or three sentences about your business and your voice.",
        "Save it. They use it from their next job onwards.",
      ],
      where: "/console/agents",
      whereLabel: "Open Your team",
      done: false,
    },
    {
      key: "connect",
      title: "Connect Facebook or Instagram",
      why: "Nothing can be published until a channel is connected. You sign in with the channel once, and we keep the access safe.",
      what: [
        "Open Channels and choose the account you want to post to.",
        "Sign in with Facebook and approve the access.",
        "Come back and the account shows as connected.",
      ],
      where: "/console/integrations",
      whereLabel: "Open Channels",
      done: connected,
    },
    {
      key: "ask",
      title: "Ask for your first piece of content",
      why: "Your team writes posts, captions and videos from a short instruction. You do not need a brief.",
      what: [
        "Open Content and describe what you want, for example: announce our new collection to people who follow us.",
        "You can also add your own photos or videos for them to work with.",
      ],
      where: "/console/content",
      whereLabel: "Open Content",
      done: wroteSomething,
    },
    {
      key: "approve",
      title: "Approve and publish",
      why: "Nothing reaches your customers and no money moves until you say yes. That is the one decision only you make.",
      what: [
        "Open Waiting for you and read what your team wants to do.",
        "Choose yes or no, and add a note if it helps you later.",
        "Your team does the rest and records what went out.",
      ],
      where: "/console/approvals",
      whereLabel: "Open Waiting for you",
      done: decided || published,
    },
  ];

  const finished = steps.filter((step) => step.done).length;

  return (
    <div className="stack" style={{ gap: "24px" }}>
      <Card
        title="Your walkthrough"
        subtitle={`${finished} of ${steps.length} steps done. Work down the list, or jump to the step you need.`}
      >
        {loading ? <LoadingState label="Checking what is already done" /> : null}
        {error ? <ErrorNotice message={error} /> : null}
        {!loading && !error ? (
          <div className="guide">
            {steps.map((step, index) => (
              <article className="guide__step" key={step.key} data-done={step.done}>
                <span className="guide__number">{String(index + 1).padStart(2, "0")}</span>
                <div className="guide__body">
                  <h3 className="guide__title">
                    {step.title}
                    {step.done ? <span className="badge badge--ok">Done</span> : null}
                  </h3>
                  <p className="muted">{step.why}</p>
                  <ul className="guide__list">
                    {step.what.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="btn btn--small"
                    onClick={() => navigate(step.where)}
                  >
                    {step.whereLabel}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </Card>

      <Card title="What happens after this" subtitle="How a request travels through your team.">
        <ol className="guide__flow">
          <li>You describe what you want.</li>
          <li>Your team plans it, researches your market and writes it.</li>
          <li>They create the images, carousels and videos to go with it.</li>
          <li>It waits for you under Waiting for you.</li>
          <li>You say yes and it goes out to the channels you connected.</li>
          <li>Your team reads the results and suggests what to change next.</li>
        </ol>
      </Card>

      <Card
        title="Going bigger"
        subtitle="One campaign does the whole job, from the first idea to the numbers."
      >
        <p className="muted">
          On the Content screen you can start a campaign instead of asking for one thing. Your team
          then plans it, researches the market, writes the words, makes a picture and a short video,
          and brings the whole thing to you in one place. You approve it, it goes out, and the
          results come back the same way.
        </p>
        <button type="button" className="btn" onClick={() => navigate("/console/content")}>
          Start a campaign
        </button>
      </Card>
    </div>
  );
}
