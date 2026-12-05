import { navigate } from "../hooks/useHashPath";
import { ArrowIcon } from "../components/icons";
import { Logo } from "../components/ui";

const CHECKS: Array<{ title: string; body: string }> = [
  {
    title: "Credentials never reach the model",
    body: "Provider tokens are resolved server-side by the integration layer, encrypted at rest, and scoped to one tenant.",
  },
  {
    title: "Deny first, then allow",
    body: "Every tool call is filtered against a policy with explicit denies, spend caps and approval requirements.",
  },
  {
    title: "Row level security on every tenant table",
    body: "Tenant isolation is enforced in Postgres, not in application code, so a client-supplied tenant id cannot widen access.",
  },
  {
    title: "An audit trail for every decision",
    body: "Approvals, rejections, runs and tool calls are recorded with the actor, the target and the reason.",
  },
];

const PLANS: Array<{
  name: string;
  price: string;
  unit: string;
  summary: string;
  features: string[];
  featured?: boolean;
  cta: string;
}> = [
  {
    name: "Starter",
    price: "$149",
    unit: "per month",
    summary: "One team proving the operating model on a single client.",
    features: [
      "1 workspace, 3 agents, 2 channels",
      "Direct platform connections",
      "Approval queue with reasons",
      "Email support, business hours",
    ],
    cta: "Start with one campaign",
  },
  {
    name: "Growth",
    price: "$490",
    unit: "per month",
    summary: "Agencies running many clients through one governed pipeline.",
    features: [
      "5 workspaces, full agent roster",
      "Up to 10 channels per tenant",
      "Spend caps and daily action limits",
      "Audit log and Prometheus metrics",
      "Priority support",
    ],
    featured: true,
    cta: "Open the console",
  },
  {
    name: "Enterprise",
    price: "Custom",
    unit: "annual agreement",
    summary: "Regulated teams that need their own cloud and their own keys.",
    features: [
      "Private deployment, SSO, SCIM",
      "Customer-managed encryption keys",
      "Dedicated automation runtime",
      "Custom retention and residency",
    ],
    cta: "Talk to us",
  },
];

export function Governance(): JSX.Element {
  return (
    <section className="section section--ruled" id="security">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Governance</span>
          <h2 className="section__title">
            The part that decides whether an agent is allowed to press publish.
          </h2>
        </div>
        <p className="section__lede">
          An agent that can spend money is an agent that needs a policy. mediatic treats the
          executor as the authority: the model proposes, the policy decides, and a human
          signs off where the policy says a human must.
        </p>
      </div>

      <div className="governance">
        <div className="checklist reveal">
          {CHECKS.map((check) => (
            <article className="checklist__item" key={check.title}>
              <h3>{check.title}</h3>
              <p>{check.body}</p>
            </article>
          ))}
        </div>

        <div className="quote reveal">
          <p>
            “We stopped asking which tool published the ad. The trail already says who, what,
            under which policy, and with whose key.”
          </p>
          <footer>Head of growth operations · multi-brand retail group</footer>
        </div>
      </div>
    </section>
  );
}

export function Pricing(): JSX.Element {
  return (
    <section className="section section--ruled" id="pricing">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Pricing</span>
          <h2 className="section__title">Priced per operating team, not per ad account.</h2>
        </div>
        <p className="section__lede">
          mediatic is the layer that runs your campaigns. Media spend still flows directly from
          your ad accounts to Meta, Google and the rest, so the platform never takes a
          percentage of your budget.
        </p>
      </div>

      <div className="pricing reveal">
        {PLANS.map((plan) => (
          <article className={plan.featured ? "plan plan--featured" : "plan"} key={plan.name}>
            <div>
              <h3 className="plan__name">{plan.name}</h3>
              <p className="muted" style={{ marginTop: "6px" }}>
                {plan.summary}
              </p>
            </div>
            <div className="plan__price">
              {plan.price} <small>{plan.unit}</small>
            </div>
            <ul className="plan__features">
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <button
              type="button"
              className={plan.featured ? "btn btn--accent" : "btn"}
              onClick={() => navigate("/console/overview")}
            >
              {plan.cta}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

export function CallToAction(): JSX.Element {
  return (
    <section className="cta">
      <div className="cta__inner reveal">
        <h2 className="cta__title">Bring one campaign. Watch it travel end to end.</h2>
        <div className="row">
          <button type="button" className="btn btn--accent" onClick={() => navigate("/console/overview")}>
            Open the console <ArrowIcon />
          </button>
          <button type="button" className="btn" onClick={() => navigate("/console/signin")}>
            Sign in
          </button>
        </div>
      </div>
    </section>
  );
}

export function Footer(): JSX.Element {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div>
          <Logo />
          <p className="footer__blurb">
            An operating system for AI marketing and advertising. Plan, create, distribute and
            govern every channel from one place.
          </p>
        </div>
        <div className="footer__col">
          <h4>Platform</h4>
          <ul>
            <li>
              <a href="#agents">Agent registry</a>
            </li>
            <li>
              <a href="#integrations">Integrations</a>
            </li>
            <li>
              <a href="#platform">Operating model</a>
            </li>
            <li>
              <a href="#security">Governance</a>
            </li>
          </ul>
        </div>
        <div className="footer__col">
          <h4>Build</h4>
          <ul>
            <li>
              <a href="#pricing">Pricing</a>
            </li>
            <li>
              <button type="button" className="footer__link" onClick={() => navigate("/console/signin")}>
                Console
              </button>
            </li>
            <li>
              <button type="button" className="footer__link" onClick={() => navigate("/console/settings")}>
                Service status
              </button>
            </li>
          </ul>
        </div>
        <div className="footer__col">
          <h4>Company</h4>
          <ul>
            <li>
              <a href="#security">Security</a>
            </li>
            <li>
              <a href="#pricing">Contact sales</a>
            </li>
            <li>
              <button type="button" className="footer__link" onClick={() => navigate("/console/overview")}>
                Documentation
              </button>
            </li>
          </ul>
        </div>
      </div>
      <div className="footer__base">
        <span>© 2026 mediatic</span>
        <span>Backend, queues and automations run on infrastructure you can inspect</span>
      </div>
    </footer>
  );
}
