import { navigate } from "../hooks/useHashPath";
import { ArrowIcon } from "../components/icons";
import { Logo } from "../components/ui";

const CONTROLS: Array<{ title: string; body: string }> = [
  {
    title: "Nothing is published without you",
    body: "Every post, campaign and budget change waits in “Waiting for you” until someone approves it.",
  },
  {
    title: "Your budget is a hard limit",
    body: "You set the cap. The agents work inside it, and they cannot raise it without asking you first.",
  },
  {
    title: "Your logins stay yours",
    body: "Access details are encrypted on our servers and never shown to the agents or to your browser.",
  },
  {
    title: "Your data stays yours",
    body: "Every business is separated at the database level. Your campaigns and customers are never mixed with another business.",
  },
  {
    title: "Every action is written down",
    body: "Who approved what, what was published and when — all in a record you can read and export.",
  },
];

const NEVER: Array<{ title: string; body: string }> = [
  {
    title: "They never change your billing or plan",
    body: "No upgrades, no extra spend, no changes to how you pay a platform.",
  },
  {
    title: "They never send money to themselves",
    body: "Budget caps are enforced on every purchase, not checked afterwards.",
  },
  {
    title: "They never publish without approval",
    body: "If a rule requires your sign-off, the work stops and waits for you.",
  },
  {
    title: "They never delete your past work",
    body: "Campaigns, drafts and reports stay available so you can always check what happened.",
  },
];

const FAQ: Array<{ question: string; answer: string }> = [
  {
    question: "Do I still need to be in the ad accounts?",
    answer:
      "Only for the decisions. You connect your accounts once, your agents do the day-to-day work, and you approve the things that reach your customers or spend your money.",
  },
  {
    question: "Will the agents change anything on their own?",
    answer:
      "No. Connecting an account does not change a single thing in it. Every publish, campaign change and budget adjustment is either within a limit you set, or it waits for you.",
  },
  {
    question: "What does it cost?",
    answer:
      "It is free while we build with early users. Later it is one flat monthly price per business. We never take a percentage of your media spend — your budget goes straight from your account to the platforms.",
  },
  {
    question: "Do I need to talk to it like a chatbot all day?",
    answer:
      "No. Set your goals and guardrails once. The agents then work in the background, and the console only asks you when there is a real decision to make.",
  },
  {
    question: "Which platforms do you support?",
    answer:
      "Google Ads, Meta, TikTok, LinkedIn, Pinterest, Reddit, Snapchat, YouTube and WhatsApp, plus a few aggregators for reach. Each channel shows exactly what it can do before you connect it.",
  },
  {
    question: "Can I change how an agent behaves?",
    answer:
      "Yes. Every agent has an instruction sheet you can rewrite in the console — budget limits, tone, what to focus on — and the change applies to its next run.",
  },
];

export function Governance(): JSX.Element {
  return (
    <section className="section section--ruled" id="control">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">You stay in charge</span>
          <h2 className="section__title">
            The agents do the work. You keep the keys, the budget and the final say.
          </h2>
        </div>
        <p className="section__lede">
          An agent that can spend money needs rules, not promises. Every guardrail here is
          enforced in the platform, not just written in a prompt — so the limits hold even if an
          agent tries to stretch them.
        </p>
      </div>

      <div className="governance">
        <div className="checklist reveal">
          {CONTROLS.map((check) => (
            <article className="checklist__item" key={check.title}>
              <h3>{check.title}</h3>
              <p>{check.body}</p>
            </article>
          ))}
        </div>

        <div className="reveal">
          <h3 className="section__title" style={{ fontSize: "28px" }}>
            What your agents will never do
          </h3>
          <div className="checklist">
            {NEVER.map((item) => (
              <article className="checklist__item" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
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
          <span className="eyebrow">Cost</span>
          <h2 className="section__title">
            One flat price per business. Never a percentage of your ad spend.
          </h2>
        </div>
        <p className="section__lede">
          Your media budget never passes through us: money moves from your ad account straight to
          Meta, Google and the rest. We charge for running the layer that does the work — and
          while we build with early users, that is free.
        </p>
      </div>

      <div className="pricing reveal">
        <article className="plan plan--featured">
          <div>
            <h3 className="plan__name">Early access</h3>
            <p className="muted" style={{ marginTop: "6px" }}>
              For the businesses helping us shape it.
            </p>
          </div>
          <div className="plan__price">
            Free <small>while we build together</small>
          </div>
          <ul className="plan__features">
            <li>Your own ad accounts and channels</li>
            <li>The full agent team with editable instructions</li>
            <li>Approvals, budgets and guardrails</li>
            <li>Direct access to the people building it</li>
          </ul>
          <button
            type="button"
            className="btn btn--accent"
            onClick={() => navigate("/console/overview")}
          >
            Start free
          </button>
        </article>

        <article className="plan">
          <div>
            <h3 className="plan__name">At launch</h3>
            <p className="muted" style={{ marginTop: "6px" }}>
              For agencies and teams running several brands.
            </p>
          </div>
          <div className="plan__price">
            One price <small>per business, per month</small>
          </div>
          <ul className="plan__features">
            <li>Everything in early access</li>
            <li>Multiple brands and workspaces</li>
            <li>Shared approvals and team roles</li>
            <li>Priority support</li>
          </ul>
          <button type="button" className="btn" onClick={() => navigate("/console/signup")}>
            Join early access
          </button>
        </article>
      </div>
    </section>
  );
}

export function Faq(): JSX.Element {
  return (
    <section className="section section--ruled" id="faq">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Questions</span>
          <h2 className="section__title">The things people ask us first.</h2>
        </div>
      </div>

      <div className="faq reveal">
        {FAQ.map((item) => (
          <article className="faq__item" key={item.question}>
            <h3 className="faq__question">{item.question}</h3>
            <p className="faq__answer">{item.answer}</p>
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
            Start free <ArrowIcon />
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
            AI agents that run your ads: research, creative, publishing, media buying and
            reporting, with you approving every important step.
          </p>
        </div>
        <div className="footer__col">
          <h4>How it works</h4>
          <ul>
            <li>
              <a href="#how-it-works">The four steps</a>
            </li>
            <li>
              <a href="#your-agents">What the agents do</a>
            </li>
            <li>
              <a href="#agents">Your team</a>
            </li>
          </ul>
        </div>
        <div className="footer__col">
          <h4>Channels</h4>
          <ul>
            <li>
              <a href="#integrations">What you can connect</a>
            </li>
            <li>
              <a href="#control">You stay in charge</a>
            </li>
            <li>
              <a href="#faq">Questions</a>
            </li>
          </ul>
        </div>
        <div className="footer__col">
          <h4>Get started</h4>
          <ul>
            <li>
              <button type="button" className="footer__link" onClick={() => navigate("/console/signup")}>
                Start free
              </button>
            </li>
            <li>
              <button type="button" className="footer__link" onClick={() => navigate("/console/signin")}>
                Sign in
              </button>
            </li>
            <li>
              <a href="#pricing">Cost</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="footer__base">
        <span>© 2026 mediatic</span>
        <span>Your ad budget always goes straight from your accounts to the platforms</span>
      </div>
    </footer>
  );
}
