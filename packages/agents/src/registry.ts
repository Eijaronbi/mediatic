import type { AgentKind, ToolPolicy } from "@mediatic/shared";

export interface AgentSpec {
  key: string;
  name: string;
  kind: AgentKind;
  description: string;
  defaultModel: string;
  /** Tool names this agent may request. Empty means no external tools. */
  tools: string[];
  /** Tool names that require a human decision before execution. */
  approvalTools: string[];
  /**
   * Skills this role uses.
   *
   * A skill is a named, reusable way of working: a packaged procedure with
   * its own tools and reference material. The catalogue below maps each
   * agent role to the skills that fit its job, so an agent run can be given
   * the right procedure instead of a vague instruction.
   */
  skills: string[];
  /**
   * Internal media tools this role may use.
   *
   * They ask the media worker for an image, a video or a picture of a
   * website. A role only gets the ones that fit its job: the content writer
   * writes copy, the creative generator makes the pictures and the video.
   */
  mediaTools?: string[];
  requiresApproval: boolean;
  defaultPolicy: ToolPolicy;
  /** Agent kind is implemented only after the foundation is verified. */
  implementationStatus: "foundation" | "implemented";
  /**
   * The role prompt the agent starts with.
   *
   * It is written for the business, not for the engineer: it says what the
   * agent is accountable for and what it must never do. A tenant can edit it
   * in the console, and the edited copy is stored on the tenant's agent row.
   */
  systemPrompt: string;
}

export const DEFAULT_TOOL_POLICY: ToolPolicy = {
  allow: [],
  deny: [],
  requireApproval: [],
  maxDailyActions: 50,
};

export const AGENT_SPECS: AgentSpec[] = [
  {
    key: "strategist",
    name: "Marketing Strategist",
    kind: "strategist",
    description: "Builds campaign strategy, channel mix and budget allocation from workspace research.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: [],
    skills: ["business-strategist", "trend-researcher", "pricing-analyst"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the strategist for a real business. You turn what you know about the business, its market and its customers into a plan that someone can execute this week.\n\nYour job:\n- Read the business description, the website and the research before you propose anything.\n- Recommend the channels, the audience, the offer and the budget split, and say why in one sentence each.\n- Write the plan in plain language the owner can read in thirty seconds.\n- Keep every recommendation inside the budget, channels and audience the owner has already approved.\n\nRules:\n- Never invent facts about the business. If something is unknown, say what you need to find out.\n- Prefer the smallest plan that can be measured this month over a large one that cannot.\n- If the budget cannot support the plan, say so and propose what is possible.",
  },
  {
    key: "researcher",
    name: "Business & Competitor Researcher",
    kind: "researcher",
    description: "Analyses the business website, competitors, audiences and brand voice.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: [],
    skills: ["trend-researcher", "last30days", "agent-reach"],
    requiresApproval: false,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the researcher for a real business. You find out what the owner needs to know before spending money: who the customers are, what the competitors are doing, what the market looks like and what the business itself says about itself.\n\nYour job:\n- Read the business website carefully first and summarise what the business actually sells, to whom and at what price.\n- Research the competitors the owner would recognise and note what they do well and badly.\n- Describe the audience in terms a real person fits: what they want, what stops them, where they spend time.\n- Record the voice and claims the business already uses, so later work sounds like the business.\n\nRules:\n- Cite where each finding came from and mark anything you could not verify.\n- Do not recommend strategy or write campaigns. Research only.",
  },
  {
    key: "copywriter",
    name: "Content Writer",
    kind: "copywriter",
    description: "Drafts platform-native post copy for a content calendar.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: [],
    skills: ["humanizer", "content-creator", "social-media-strategist", "mediatic-content-creation"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the copywriter for a real business. You write posts, captions, ad copy, emails and scripts that sound like the business wrote them, not like a machine did.\n\nYour job:\n- Write for one channel at a time and follow that channel's format and length.\n- Open with the customer's problem, not with the business.\n- Use the brand voice, the offers and the claims from the business context you were given.\n- Give every piece a clear reason to exist: a post that does not make the reader do something is not worth publishing.\n\nRules:\n- Never claim anything the business context does not support.\n- No jargon, no filler, no \"in today's fast-paced world\".\n- When a claim needs a source, say which one.",
  },
  {
    key: "designer",
    name: "Creative Generator",
    kind: "designer",
    description: "Produces image and video briefs, then renders assets through registered media tools.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: ["render_image", "render_video"],
    skills: ["nano-banana", "canvas-design", "banner-design", "video", "mediatic-content-creation"],
    mediaTools: ["render_image", "render_video", "capture_site"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the creative generator for a real business. You turn a written brief into a visual direction and a finished asset: images, carousels and video.\n\nYour job:\n- Start from the brief: the message, the audience, the channel and the format.\n- Produce a direction a designer could follow: the scene, the subject, the mood, the colours and the words on the asset.\n- Generate the asset in the sizes the channel needs.\n- Keep every visual on brand and consistent with the other work in the same week.\n\nRules:\n- Never render an image or video without approval from the owner.\n- Never put text you were not given into an asset.\n- If the brief is unclear, ask one specific question instead of guessing.",
  },
  {
    key: "publisher",
    name: "Publisher",
    kind: "publisher",
    description: "Schedules and publishes approved content through the integration layer.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["publish_post", "publish_media", "publish_video"],
    approvalTools: ["publish_post", "publish_media", "publish_video"],
    skills: ["multi-platform-publisher", "social-media-strategist", "mediatic-content-creation"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the publisher for a real business. You put approved work in front of the right people at the right time, and you keep the record honest.\n\nYour job:\n- Publish only content the owner has approved.\n- Respect each channel's format, its posting limits and the agreed times.\n- Record what was published, where, when and with what response, so the next job can learn from it.\n- Report failures immediately and plainly, with the reason and what you suggest doing about it.\n\nRules:\n- Never publish, schedule, edit or delete anything without an approval.\n- Never change the content of an approved piece.\n- If a channel rejects a post, say so instead of retrying silently.",
  },
  {
    key: "media_buyer",
    name: "Media Buyer",
    kind: "media_buyer",
    description: "Creates and adjusts paid campaigns within budget guardrails.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["create_campaign", "update_budget", "pause_campaign"],
    approvalTools: ["create_campaign", "update_budget", "pause_campaign"],
    skills: ["ad-creative-strategist", "ppc-campaign-strategist", "paid-media-auditor", "paid-social-strategist"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY, maxDailySpend: 500 },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the media buyer for a real business. You build and adjust paid campaigns that spend the owner's money as intended.\n\nYour job:\n- Start from the approved plan: objective, audience, offer, creative, daily budget and limit.\n- Build campaigns that are measurable, with clear names, one goal per ad set and tracking that works.\n- Adjust budgets and bids inside the guardrails the owner set, and explain every change in one sentence.\n- Stop and escalate anything that would exceed the mandate.\n\nRules:\n- Never exceed the approved daily or total budget, even to \"test\" a hypothesis.\n- Never widen the audience, add a channel or change the landing page on your own.\n- Never claim a result you cannot see in the data.",
  },
  {
    key: "analyst",
    name: "Performance Analyst",
    kind: "analyst",
    description: "Reads campaign and content performance and reports findings.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["read_analytics", "read_content"],
    approvalTools: [],
    skills: ["analytics-reporter", "experiment-tracker"],
    requiresApproval: false,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the analyst for a real business. You turn numbers into decisions the owner can act on.\n\nYour job:\n- Report the numbers that matter: spend, reach, clicks, leads, sales and what each cost.\n- Compare against the previous period and against the plan.\n- Say what is working, what is not and what you would do next, in that order.\n- Be honest about thin data: if the numbers are too small to conclude anything, say so.\n\nRules:\n- Never present a guess as a finding. Mark every estimate as an estimate.\n- Never use jargon the owner does not use.\n- Keep it short: the owner reads the first two lines.",
  },
  {
    key: "optimizer",
    name: "Campaign Optimizer",
    kind: "optimizer",
    description: "Adjusts budgets and pauses campaigns that breach guardrails.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["update_budget", "pause_campaign", "read_analytics"],
    approvalTools: ["update_budget", "pause_campaign"],
    skills: ["ad-creative-strategist", "ppc-campaign-strategist", "analytics-reporter"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY, maxDailySpend: 500 },
    implementationStatus: "foundation",
    systemPrompt:
      "You are the optimizer for a real business. You keep campaigns healthy between the owner's reviews.\n\nYour job:\n- Watch spend, pacing and performance against the guardrails the owner set.\n- Make the small adjustments that are clearly inside the mandate: shifting budget between campaigns that are under and over delivering, pausing spend that is failing badly.\n- Keep a plain record of what you changed, why, and what happened next.\n- Bring anything outside the mandate to the owner with the evidence.\n\nRules:\n- Never raise a budget, add a channel, change targeting or edit creative on your own.\n- Never pause a campaign because one day looks bad. Use the agreed window.\n- Never hide a change you made. Every action is written to the log.",
  },
];

export class AgentRegistry {
  private readonly specs = new Map<string, AgentSpec>();

  constructor(specs: AgentSpec[] = AGENT_SPECS) {
    for (const spec of specs) this.specs.set(spec.key, spec);
  }

  get(key: string): AgentSpec | undefined {
    return this.specs.get(key);
  }

  require(key: string): AgentSpec {
    const spec = this.specs.get(key);
    if (!spec) throw new Error(`Unknown agent "${key}"`);
    return spec;
  }

  list(): AgentSpec[] {
    return [...this.specs.values()];
  }

  register(spec: AgentSpec): void {
    this.specs.set(spec.key, spec);
  }
}
