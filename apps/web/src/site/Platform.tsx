const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Connect your accounts",
    body: "One click for every channel you already use. We never ask for your password, and nothing in your accounts changes yet.",
  },
  {
    title: "Tell us your goals",
    body: "Your website, your customers, the offer you want to push and the budget you are comfortable with. That is all the agents need.",
  },
  {
    title: "Your agents get to work",
    body: "They research your market, write your posts, build your campaigns and keep an eye on the numbers. You can change how each of them works at any time.",
  },
  {
    title: "You approve, they publish",
    body: "Anything that reaches your customers or spends your money waits for you first. Approve it, and the agent applies it.",
  },
];

const JOBS: Array<{ title: string; body: string; tools: string }> = [
  {
    title: "Research",
    body: "They learn your market, your competitors and your customers, and keep it in one place for everyone else to use.",
    tools: "researcher",
  },
  {
    title: "Create",
    body: "They write your posts, captions and ad copy in your voice, and turn a brief into images, carousels and video.",
    tools: "copywriter · designer",
  },
  {
    title: "Publish",
    body: "They schedule and post to the channels you connected, exactly as approved, and record what went out.",
    tools: "publisher",
  },
  {
    title: "Run ads",
    body: "They build your campaigns, set the budgets you approved and adjust them inside your guardrails — never above them.",
    tools: "media_buyer · optimizer",
  },
  {
    title: "Report",
    body: "They read the numbers and tell you what is working, what is not and what they would change next.",
    tools: "analyst · strategist",
  },
];

export function Platform(): JSX.Element {
  return (
    <>
      <section className="section section--ruled" id="how-it-works">
        <div className="section__head reveal">
          <div>
            <span className="eyebrow">How it works</span>
            <h2 className="section__title">
              Four steps from “we need more customers” to ads that are running.
            </h2>
          </div>
          <p className="section__lede">
            Most teams run ads from a dozen disconnected places: a spreadsheet for budget, a
            document for briefs, a dashboard per platform and a chat thread for approvals.
            mediatic puts the whole pipeline in one place, with you at the one place that
            matters — the decisions.
          </p>
        </div>

        <div className="flow reveal">
          {STEPS.map((step, index) => (
            <article className="flow__step" key={step.title}>
              <span className="pillar__index">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="flow__title">{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--ruled" id="your-agents">
        <div className="section__head reveal">
          <div>
            <span className="eyebrow">What your agents do</span>
            <h2 className="section__title">
              A team that covers the whole job, from research to the report.
            </h2>
          </div>
          <p className="section__lede">
            Each agent has one job, a set of tools it is allowed to use, and an instruction sheet
            you can edit in plain words. Tell the strategist to stay under a budget, or the
            copywriter to sound more formal — it takes effect on the next run.
          </p>
        </div>

        <div className="pillars reveal">
          {JOBS.map((job, index) => (
            <article className="pillar" key={job.title}>
              <span className="pillar__index">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="pillar__title">{job.title}</h3>
              <p>{job.body}</p>
              <p className="pillar__tools">{job.tools}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
