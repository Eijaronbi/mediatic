import { navigate } from "../hooks/useHashPath";
import { AuthButton } from "../components/AuthButtons";
import { ArrowIcon } from "../components/icons";
import { Logo } from "../components/ui";
import { useSiteText } from "./content";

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

export function Pricing(): JSX.Element {
  const text = useSiteText();

  return (
    <section className="section section--ruled" id="pricing">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">{text("pricing.eyebrow")}</span>
          <h2 className="section__title">{text("pricing.title")}</h2>
        </div>
        <p className="section__lede">{text("pricing.lede")}</p>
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
          <AuthButton mode="signup" className="btn">
            Join early access
          </AuthButton>
        </article>
      </div>
    </section>
  );
}

export function Faq(): JSX.Element {
  const text = useSiteText();

  return (
    <section className="section section--ruled" id="faq">
      <div className="section__head reveal">
        <div>
          <span className="eyebrow">{text("faq.eyebrow")}</span>
          <h2 className="section__title">{text("faq.title")}</h2>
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
  const text = useSiteText();

  return (
    <section className="cta">
      <div className="cta__inner reveal">
        <h2 className="cta__title">{text("cta.title")}</h2>
        <div className="row">
          <button type="button" className="btn btn--accent" onClick={() => navigate("/console/overview")}>
            {text("cta.primary")} <ArrowIcon />
          </button>
          <AuthButton mode="signin" className="btn">
            {text("cta.secondary")}
          </AuthButton>
        </div>
      </div>
    </section>
  );
}

export function Footer(): JSX.Element {
  const text = useSiteText();

  return (
    <footer className="footer">
      <div className="footer__inner">
        <div>
          <Logo />
          <p className="footer__blurb">{text("footer.blurb")}</p>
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
              <a href="#pricing">Cost</a>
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
              <AuthButton mode="signup" className="footer__link">
                Start free
              </AuthButton>
            </li>
            <li>
              <AuthButton mode="signin" className="footer__link">
                Sign in
              </AuthButton>
            </li>
            <li>
              <a href="#pricing">Cost</a>
            </li>
          </ul>
        </div>
        <div className="footer__col">
          <h4>Legal</h4>
          <ul>
            <li>
              <a href="/privacy-policy/">Privacy Policy</a>
            </li>
            <li>
              <a href="/terms/">Terms of Service</a>
            </li>
            <li>
              <a href="/data-deletion/">Data Deletion Instructions</a>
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
