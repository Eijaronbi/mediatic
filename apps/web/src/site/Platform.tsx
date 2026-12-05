const PILLARS: Array<{ title: string; body: string; tools: string }> = [
  {
    title: "Plan",
    body: "A strategist turns a business objective into a channel plan, with the budget split and the audience defined before a single ad is created.",
    tools: "strategist · researcher",
  },
  {
    title: "Create",
    body: "Copywriters and designers produce the creative variants per platform, in the format each channel actually accepts.",
    tools: "copywriter · designer",
  },
  {
    title: "Distribute",
    body: "Publishers and media buyers push campaigns into the ad platforms and social channels, using the tenant's own credentials.",
    tools: "publisher · media_buyer",
  },
  {
    title: "Govern",
    body: "Approvers see exactly what will be sent and where, and either sign it off or block it. Optimizers and analysts read the results back.",
    tools: "approver · optimizer · analyst",
  },
];

const FLOW: Array<{ title: string; body: string }> = [
  {
    title: "Intent",
    body: "A marketer states the objective and the constraints. The agent reads tenant context instead of guessing.",
  },
  {
    title: "Proposal",
    body: "The agent proposes a concrete action set. Nothing is executed yet, so the proposal can be reviewed line by line.",
  },
  {
    title: "Policy",
    body: "The executor applies the tenant policy: deny first, spend caps, and approval rules that can only be widened deliberately.",
  },
  {
    title: "Execution",
    body: "Approved actions run against the real channel, credentials stay server-side, and every call is written to the audit trail.",
  },
];

export function Platform(): JSX.Element {
  return (
    <>
      <section className="section section--ruled" id="platform">
        <div className="section__head reveal">
          <div>
            <span className="eyebrow">The operating model</span>
            <h2 className="section__title">
              Your channels are fragments. mediatic is the layer that makes them one campaign.
            </h2>
          </div>
          <p className="section__lede">
            Most teams run ads from a dozen disconnected tools: a spreadsheet for budget, a
            document for briefs, a dashboard per platform, and a chat thread for approvals.
            mediatic replaces that sprawl with a single governed pipeline where an agent can
            only act inside a policy the business approved.
          </p>
        </div>

        <div className="pillars reveal">
          {PILLARS.map((pillar, index) => (
            <article className="pillar" key={pillar.title}>
              <span className="pillar__index">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="pillar__title">{pillar.title}</h3>
              <p>{pillar.body}</p>
              <p className="pillar__tools">{pillar.tools}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--ruled">
        <div className="section__head reveal">
          <div>
            <span className="eyebrow">How an action travels</span>
            <h2 className="section__title">Nothing ships until a policy and a person allow it.</h2>
          </div>
          <p className="section__lede">
            The model proposes, the executor decides, the integration layer holds the
            credentials, and the channel receives the work. Agents never see a token.
          </p>
        </div>

        <div className="flow reveal">
          {FLOW.map((step) => (
            <article className="flow__step" key={step.title}>
              <h3 className="flow__title">{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
