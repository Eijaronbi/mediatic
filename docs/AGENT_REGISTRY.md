# mediatic agent registry

The registry in `packages/agents/src/registry.ts` is the catalogue of agents the
platform knows about. Each entry declares what the agent is for, which tools it may
request, and which of those tools need a human decision.

## Registered agents

| Key | Kind | Tools | Approval | Status |
| --- | --- | --- | --- | --- |
| `strategist` | strategist | none yet | yes | foundation |
| `researcher` | researcher | none yet | no | foundation |
| `copywriter` | copywriter | none yet | yes | foundation |
| `designer` | designer | none yet | yes | foundation |
| `publisher` | publisher | publish_post, publish_media, publish_video | yes | foundation |
| `media_buyer` | media_buyer | create_campaign, update_budget, pause_campaign | yes | foundation |
| `analyst` | analyst | read_analytics, read_content | no | foundation |
| `optimizer` | optimizer | update_budget, pause_campaign, read_analytics | yes | foundation |

## Instructions and skills

Each agent carries a default `systemPrompt` — what the role is accountable for and what it must
never do — and the list of skills it follows. A tenant can edit the prompt in the console; the
edited copy is stored on the tenant's agent row and the default can be restored at any time.

| Key | Default prompt | Skills |
| --- | --- | --- |
| `strategist` | plan, channel mix, budget split, in the owner's language | business-strategist, trend-researcher, pricing-analyst |
| `researcher` | market, competitors, audience, brand voice | trend-researcher, last30days, agent-reach |
| `copywriter` | platform-native copy in the business's voice | humanizer, content-creator, social-media-strategist, mediatic-content-creation |
| `designer` | direction plus a finished asset | nano-banana, canvas-design, banner-design, video, mediatic-content-creation |
| `publisher` | approved work only, published and recorded | multi-platform-publisher, social-media-strategist, mediatic-content-creation |
| `media_buyer` | measurable campaigns inside the budget | ad-creative-strategist, ppc-campaign-strategist, paid-media-auditor, paid-social-strategist |
| `analyst` | the numbers, then what to do | analytics-reporter, experiment-tracker |
| `optimizer` | small changes inside the mandate | ad-creative-strategist, ppc-campaign-strategist, analytics-reporter |

Prompt endpoints (tenant-scoped, role checked, audited):

```
GET  /v1/tenants/:tenantId/agents/:agentKey/prompt
PUT  /v1/tenants/:tenantId/agents/:agentKey/prompt
POST /v1/tenants/:tenantId/agents/:agentKey/prompt/reset
```

`foundation` means the agent is registered and its policy is enforced, but its full
marketing workflow is not implemented yet. The brief was explicit: establish the
foundation first, do not build every agent at once.

## Execution model

```
agent run
  → Planner.plan()          model proposes tool calls
  → ToolExecutor.executeTools()
      → policy (allow / deny)
      → guardrails (daily actions, daily spend)
      → approval (human decision)
      → CredentialStore (tenant-scoped)
      → IntegrationRegistry (adapter + tier)
      → adapter.execute()
  → tool_calls + agent_runs + audit_log
```

A model never receives a credential and never performs a network call itself.

## Tool naming

Tools may be referenced two ways:

- Unqualified, for example `publish_post`. The registry resolves it across tiers and
  binds to the direct platform adapter.
- Qualified, for example `ayrshare.publish_post`. This binds explicitly to one
  provider and is how a fallback is invoked on purpose.

## Model selection

Each agent carries a `defaultModel`. The value may be a bare model name or a
provider-prefixed reference:

```
claude-sonnet-5-5
gpt-6.2-astra
deepseek:deepseek-chat
minimax:MiniMax-M2
openrouter:openai/gpt-6.2-astra
ollama:llama3.3
```

Any OpenAI-compatible endpoint works. Per-tenant keys and base URLs override the
platform defaults.

## Adding an agent

1. Add an `AgentSpec` to `packages/agents/src/registry.ts`.
2. List only the tools the agent genuinely needs. A tighter list is a better list.
3. Put every spend-capable or publish-capable tool in `approvalTools`.
4. Set `maxDailyActions` and `maxDailySpend` to something defensible.
5. Set `implementationStatus` to `foundation` until the workflow is complete and
   tested.

## Registering an agent for a tenant

```http
POST /v1/tenants/{tenantId}/agents
Authorization: Bearer <token>
Content-Type: application/json

{
  "key": "launch_copywriter",
  "name": "Launch Copywriter",
  "kind": "copywriter",
  "model": "deepseek:deepseek-chat",
  "instructions": "Write launch posts in the brand voice stored on the workspace.",
  "requiresApproval": true,
  "toolPolicy": {
    "allow": [],
    "deny": [],
    "requireApproval": [],
    "maxDailyActions": 25
  }
}
```

## Running an agent

```http
POST /v1/tenants/{tenantId}/agents/{agentKey}/runs
```

The run is recorded as `queued`. The worker that picks it up is not implemented yet, so
a queued run will not progress on its own yet. That is a known gap, not a defect in
the registry.
