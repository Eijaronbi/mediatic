const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Connect your channels",
    body: "Link each account you already use. We never ask for your password, and nothing in your accounts changes yet.",
  },
  {
    title: "Tell us your goals",
    body: "Your website, your customers, the offer you want to push and the budget you are comfortable with. That is all the team needs.",
  },
  {
    title: "Let the team work",
    body: "They research your market, write your posts, build your campaigns and watch the numbers. You can change how each of them works at any time.",
  },
  {
    title: "You approve, they publish",
    body: "Anything that reaches your customers or spends your money waits for you first. Approve it, and the team applies it.",
  },
];

const JOBS: Array<{ title: string; body: string; tools: string }> = [
  {
    title: "Research",
    body: "They learn your market, your competitors and your customers, and keep it in one place for everyone else to use.",
    tools: "market research",
  },
  {
    title: "Create",
    body: "They write your posts, captions and ad copy in your voice, and turn a brief into images, carousels and video.",
    tools: "writing · design",
  },
  {
    title: "Publish",
    body: "They schedule and post to the channels you connected, exactly as approved, and record what went out.",
    tools: "scheduling · posting",
  },
  {
    title: "Run ads",
    body: "They build your campaigns, set the budgets you approved and adjust them inside your guardrails, never above them.",
    tools: "campaigns · budgets",
  },
  {
    title: "Report",
    body: "They read the numbers and tell you what is working, what is not and what they would change next.",
    tools: "numbers · next steps",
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
              Four steps: connect, set goals, work, approve.
            </h2>
          </div>
          <p className="section__lede">
            Most teams run ads from a dozen disconnected places: a spreadsheet for budget, a
            document for briefs, a dashboard per platform and a chat thread for approvals.
            Mediatic puts all of it in one place, and keeps you at the one place that matters,
            the decisions.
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
            <span className="eyebrow">What the team does</span>
            <h2 className="section__title">
              Five jobs, one team.
            </h2>
          </div>
          <p className="section__lede">
            Each one has a single job, a clear list of what it may do, and an instruction sheet
            you can edit in plain words. Tell the strategist to stay under a budget, or the
            writer to sound more formal. It takes effect on the next run.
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
