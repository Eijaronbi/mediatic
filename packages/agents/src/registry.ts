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
  requiresApproval: boolean;
  defaultPolicy: ToolPolicy;
  /** Agent kind is implemented only after the foundation is verified. */
  implementationStatus: "foundation" | "implemented";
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
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "researcher",
    name: "Business & Competitor Researcher",
    kind: "researcher",
    description: "Analyses the business website, competitors, audiences and brand voice.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: [],
    requiresApproval: false,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "copywriter",
    name: "Content Writer",
    kind: "copywriter",
    description: "Drafts platform-native post copy for a content calendar.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: [],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "designer",
    name: "Creative Generator",
    kind: "designer",
    description: "Produces image and video briefs, then renders assets through registered media tools.",
    defaultModel: "claude-sonnet-5-5",
    tools: [],
    approvalTools: ["render_image", "render_video"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "publisher",
    name: "Publisher",
    kind: "publisher",
    description: "Schedules and publishes approved content through the integration layer.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["publish_post", "publish_media", "publish_video"],
    approvalTools: ["publish_post", "publish_media", "publish_video"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "media_buyer",
    name: "Media Buyer",
    kind: "media_buyer",
    description: "Creates and adjusts paid campaigns within budget guardrails.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["create_campaign", "update_budget", "pause_campaign"],
    approvalTools: ["create_campaign", "update_budget", "pause_campaign"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY, maxDailySpend: 500 },
    implementationStatus: "foundation",
  },
  {
    key: "analyst",
    name: "Performance Analyst",
    kind: "analyst",
    description: "Reads campaign and content performance and reports findings.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["read_analytics", "read_content"],
    approvalTools: [],
    requiresApproval: false,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY },
    implementationStatus: "foundation",
  },
  {
    key: "optimizer",
    name: "Campaign Optimizer",
    kind: "optimizer",
    description: "Adjusts budgets and pauses campaigns that breach guardrails.",
    defaultModel: "claude-sonnet-5-5",
    tools: ["update_budget", "pause_campaign", "read_analytics"],
    approvalTools: ["update_budget", "pause_campaign"],
    requiresApproval: true,
    defaultPolicy: { ...DEFAULT_TOOL_POLICY, maxDailySpend: 500 },
    implementationStatus: "foundation",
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
