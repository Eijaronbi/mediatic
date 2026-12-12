import { navigate } from "../hooks/useHashPath";
import { ArrowIcon } from "../components/icons";
import { Logo } from "../components/ui";

const FAQ: Array<{ question: string; answer: string }> = [
  {
    question: "Do I still need to be in the ad accounts?",
    answer:
      "Only for the decisions. You connect your accounts once, the team does the day-to-day work, and you approve anything that reaches your customers or spends your money.",
  },
  {
    question: "Will anything change on its own?",
    answer:
      "No. Connecting an account does not change a single thing in it. Every publish, campaign change and budget adjustment is either within a limit you set, or it waits for you.",
  },
  {
    question: "What does it cost?",
    answer:
      "It is free while we build with early users. Later it is one flat monthly price per business. We never take a percentage of your media spend. Your budget goes straight from your account to the platforms.",
  },
  {
    question: "Do I need to talk to it like a chatbot all day?",
    answer:
      "No. Set your goals and guardrails once. The team works in the background, and the console only asks you when there is a real decision to make.",
  },
  {
    question: "Which platforms do you support?",
    answer:
      "Google Ads, Meta, TikTok, LinkedIn, X, Pinterest, Reddit, Snapchat, YouTube and WhatsApp, plus a few aggregators for reach. Each channel shows exactly what it can do before you connect it.",
  },
  {
    question: "Can I change how the team behaves?",
    answer:
      "Yes. Every member has an instruction sheet you can rewrite in the console. Budget limits, tone, what to focus on. The change applies to the next run.",
  },
  {
    question: "Who sees my password?",
    answer:
      "Your password stays with Clerk. We never see or store it. Clerk checks who you are, and we get a session token, nothing more.",
  },
  {
    question: "Can I see what changed?",
    answer:
      "Every post and every change is recorded, with who did it and when. The approvals list shows what you approved, what you rejected and when.",
  },
];

export function Pricing(): JSX.Element {
  return (
    <section className="section section--ruled" id="pricing">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">Pricing</span>
          <h2 className="section__title">
            One price per business. Never a percentage of your ad spend.
          </h2>
        </div>
        <p className="section__lede">
          Your media budget never passes through us. Money moves from your ad account straight
          to Meta, Google and the rest. We charge for the software that runs the work, and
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
            <li>The full team, with instructions you can edit</li>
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
            <li>Multiple brands and teams</li>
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
          <h2 className="section__title">What people ask us first.</h2>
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
        <h2 className="cta__title">Bring one campaign. Watch every step.</h2>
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
            A team that writes, publishes, buys ads and reports back. You approve every
            important step.
          </p>
        </div>
        <div className="footer__col">
          <h4>How it works</h4>
          <ul>
            <li>
              <a href="#how-it-works">The four steps</a>
            </li>
            <li>
              <a href="#your-agents">What the team does</a>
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
              <a href="#pricing">Pricing</a>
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
              <a href="#pricing">Pricing</a>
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
