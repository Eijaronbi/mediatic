# Publishing through mediatic

The render is the asset; the platform is how it reaches a customer. The platform owns the rules:
the agent prompts, the budget guardrails, the approval gate and the audit trail.

## Agent roles, prompts and skills

| Role | Job | Default skills |
| --- | --- | --- |
| strategist | Plan, channel mix, budget split | business-strategist, trend-researcher, pricing-analyst |
| researcher | Market, competitors, audience, brand voice | trend-researcher, last30days, agent-reach |
| copywriter | Posts, captions, ad copy, email, scripts | humanizer, content-creator, social-media-strategist, mediatic-content-creation |
| designer | Images, carousels, video cuts | nano-banana, canvas-design, banner-design, video, mediatic-content-creation |
| publisher | Schedules and publishes approved work | multi-platform-publisher, social-media-strategist, mediatic-content-creation |
| media_buyer | Campaigns inside the budget guardrails | ad-creative-strategist, ppc-campaign-strategist, paid-media-auditor, paid-social-strategist |
| analyst | The numbers and what they mean | analytics-reporter, experiment-tracker |
| optimizer | Keeps live campaigns inside the mandate | ad-creative-strategist, ppc-campaign-strategist, analytics-reporter |

Every role has a default `systemPrompt` in `packages/agents/src/registry.ts`. The owner can rewrite
it per tenant:

```
GET  /v1/tenants/:tenantId/agents/:agentKey/prompt
PUT  /v1/tenants/:tenantId/agents/:agentKey/prompt   { "systemPrompt": "..." }
POST /v1/tenants/:tenantId/agents/:agentKey/prompt/reset
```

## The two n8n workflows

### `ads_pipeline` — "Ads pipeline, end to end"

`POST /webhook/mediatic/pipeline/ads` (and an hourly trigger). Uses **only** the mediatic platform
API:

```
Run context → strategist → researcher → copywriter → designer
            → wait → check approvals → if nothing pending:
                publisher → media_buyer → optimizer → analyst → summary
              else: waiting-for-approval
```

Every step is `POST /v1/tenants/:tenantId/agents/:agentKey/runs` with `{ "input": { … },
"async": true }`. The approval check is `GET /v1/tenants/:tenantId/approvals`; when something is
waiting, the workflow stops there and the owner decides in the console.

### `account_connection` — "Connect and verify a channel account"

`POST /webhook/mediatic/integrations/connect`. Starts the third-party authorisation and verifies it:

```
Connection request → GET /v1/integrations/catalog
                   → POST /v1/tenants/:tenantId/integrations   (returns the platform's auth URL)
                   → wait for the owner to authorise
                   → GET /v1/tenants/:tenantId/integrations
                   → if connected: POST /v1/tenants/:tenantId/integrations/:connectionId/verify
                       → switch on provider → the platform's own API
                           Meta    https://graph.facebook.com/v21.0/me
                           Google  https://googleads.googleapis.com/v26/customers
                           TikTok  https://open.tiktokapis.com/v2/user/info/
                           LinkedIn https://api.linkedin.com/v2/userinfo
                   → else: authorisation-pending
```

The mediatic API keeps the token: n8n never receives it. The third-party calls in the workflow are
the platform's own account endpoints, used as an independent check that the connection is real.

## Publishing a finished asset

1. Hand the asset and the brief to the platform — `POST /v1/tenants/:tenantId/agents/designer/runs`
   records the asset, `publisher/runs` schedules it.
2. The publisher agent's tools are `publish_post`, `publish_media`, `publish_video`; all three are
   approval tools, so the owner sees the exact post, the exact channel and the exact time before it
   goes live.
3. The approval queue lives in the console under **Waiting for you**. Decisions are written to the
   audit trail with the actor, the target and the reason.
4. The `daily_content_dispatch` n8n workflow picks up due content and enqueues the publishing jobs.

## Connection flow in the console

**Connections** in the console lists the channels, and the connect button uses the same endpoint
the `account_connection` workflow uses. The OAuth state is stored hashed, the PKCE verifier is
encrypted, and the callback stores the token encrypted — so the browser never holds a credential.

## Environment variables for the workflows

| Variable | Purpose |
| --- | --- |
| `MEDIATIC_API_URL` | Base URL of the mediatic API (default `http://api:4000` inside the compose network) |
| `MEDIATIC_TOKEN` | A tenant-scoped access token used for the platform calls |
| `MEDIATIC_TENANT_ID` | Default tenant for the scheduled run |
| `MEDIATIC_BUDGET_CAP` | Default daily budget cap in the account currency |
| `META_ACCESS_TOKEN`, `GOOGLE_ACCESS_TOKEN`, `TIKTOK_ACCESS_TOKEN`, `LINKEDIN_ACCESS_TOKEN` | Only for the independent third-party check in `account_connection`; optional |
