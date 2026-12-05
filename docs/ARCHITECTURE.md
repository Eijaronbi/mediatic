# mediatic architecture

## 1. Purpose

mediatic is a multi-tenant AI Marketing and Advertising Operating System. Businesses
connect their social media and advertising accounts, then deploy specialised agents to
run strategy, content, publishing, media buying, analytics and optimisation.

This document describes the foundation built in Project Zero. It is a scaffold, not a
finished product: the agent implementations are deliberately registered but not yet
executed end to end.

## 2. Monorepo layout

```
apps/
  api/        Fastify backend, authentication, business endpoints
  web/        React + TypeScript + Vite frontend
packages/
  config/     Environment loading and validation (zod)
  shared/     Domain types, schemas, error taxonomy, logger
  database/   Supabase clients, tenant helpers, audit writer, migrations
  integrations/ Provider adapters, credential custody, HTTP layer
  agents/     Agent registry, tool policy, executor, model providers
  workflows/  Redis/BullMQ queues and the n8n client
infrastructure/
  docker/     Local development stack
  deployment/ Container images and proxy configuration
  monitoring/ Prometheus scrape config and alert rules
docs/         Architecture, setup, deployment and security notes
```

Packages are consumed by source during development (`types` points at `src`) and are
emitted to `dist` for runtime resolution. Turbo builds them in dependency order.

## 3. Layer boundaries

The dependency direction is strictly downward:

```
web  →  api  →  agents  →  integrations  →  shared
                 ↓              ↓
              workflows     database  →  shared
```

Nothing below `integrations` may import from `agents` or `api`. This keeps the
integration layer free of business rules and safe to reuse.

## 4. The integration boundary

This is the most important constraint in the system.

> Agents must not communicate directly with external platforms using arbitrary
> credentials. All external operations must go through controlled integration services
> and registered tools.

The path from a model to a provider is therefore:

```
model response
  → Planner (packages/agents/llm/*)
  → proposed tool call
  → ToolExecutor (packages/agents/executor.ts)
      → policy check  (allow / deny lists)
      → guardrail check (daily action and spend limits)
      → approval check (human decision required?)
      → CredentialStore (tenant-scoped, decrypted here only)
      → IntegrationRegistry (adapter + tier)
      → adapter.execute (HTTP call with retry and timeout)
  → tool_calls row + audit_log entry
```

Credentials exist only inside `packages/integrations`. The executor resolves them,
places them in a request, and discards them. No tool argument, model message, log line
or database row ever carries a raw provider token.

### 4.1 Adapter tiers

Adapters are ranked. Direct platform APIs always win.

| Tier | Purpose | Providers |
| --- | --- | --- |
| `direct` | The platform's own API. Full feature set, no intermediary. | meta, google, youtube, tiktok, linkedin, x, pinterest, reddit, snapchat, whatsapp |
| `aggregator` | Unified third-party provider covering several platforms. Used when a direct credential is absent or the capability is unavailable directly. | ayrshare, upload-post |
| `fallback` | Infrastructure provider for OAuth custody and proxying. | nango |

The registry resolves an unqualified tool name against tiers in order, so
`publish_post` binds to the direct platform adapter. A qualified name such as
`ayrshare.publish_post` binds explicitly to that provider.

### 4.2 Connecting an account

A channel is connected through the API, never through the browser directly.

```
POST /v1/tenants/:tenantId/integrations          →  202 authorizationUrl (OAuth)
GET  /v1/integrations/oauth/callback?code&state →  302 back into the console
POST /v1/tenants/:tenantId/integrations/:id/token → 202 api-key providers
POST /v1/tenants/:tenantId/integrations/:id/refresh → 200 OAuth refresh
POST /v1/tenants/:tenantId/integrations/:id/verify →  200 provider identity check
```

The OAuth route issues a 32-byte state, stores only its SHA-256 hash with an
encrypted PKCE verifier on the connection row, and redirects the tenant to the
provider. The callback exchanges the code, stores the tokens encrypted, asks the
provider which account the credential belongs to, clears the state and redirects
into the console. A provider without OAuth receives an API key instead, pasted
into the console and encrypted the same way.

`GET /v1/integrations/catalog` reports `configured`, `missingEnv`, `authStrategy`,
`scopes` and `approvalGates` per provider, so the console and
`scripts/preflight.mjs` tell the operator exactly which environment variables are
still missing before a deployment can connect a real account.

### 4.3 Adding a platform

A new platform needs one descriptor in
`packages/integrations/src/direct/platforms.ts`. The descriptor declares endpoints,
the credential placement, the risk class, and the approval gates. The generic
`DirectPlatformAdapter` executes every descriptor, so no bespoke HTTP client is written
per platform.

## 5. Multi-tenancy

Isolation is enforced in three independent places.

1. **Postgres row level security.** Every tenant-scoped table carries `tenant_id`.
   Policies resolve membership through `is_tenant_member()` and
   `has_tenant_role()`, both `SECURITY DEFINER` so the check cannot recurse.
   See `packages/database/migrations/0003_row_level_security.sql`.
2. **Request-scoped database client.** The API builds a Supabase client that carries
   the caller's access token, so all queries issued during a request run as that user
   and are subject to RLS.
3. **Explicit membership check.** Every tenant route resolves the caller's membership
   before touching data. A client-supplied tenant id can never widen access.

Service-role access exists only in the API process, and only for writes that must
bypass RLS (tenant creation, audit writes, job bookkeeping).

## 6. Model providers

Agents do not talk to one vendor. `packages/agents/src/llm` defines a single
`LlmProvider` interface with implementations for:

- Anthropic (native API)
- OpenAI
- Google Gemini
- Any OpenAI-compatible endpoint

The OpenAI-compatible provider is the important one. DeepSeek, MiniMax, Groq,
OpenRouter, Together, Fireworks, Mistral, xAI, Moonshot, SiliconFlow, DashScope,
Ollama and vLLM all expose the same chat-completions schema, so each is a base URL, a
key and a model name.

Providers are configured in one of two ways.

**Platform level**, via environment variables:

```
AI_PROVIDER_DEEPSEEK_API_KEY=...
AI_PROVIDER_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
AI_PROVIDER_DEEPSEEK_MODEL=deepseek-chat
AI_PROVIDER_MINIMAX_API_KEY=...
AI_PROVIDER_MINIMAX_HEADERS={"X-Custom":"value"}
```

**Tenant level**, by attaching a key to the tenant. Tenant keys are encrypted with the
same `SecretBox` used for provider tokens.

Model strings select the backend:

```
claude-sonnet-5-5                     → inferred anthropic
gpt-6.2-astra                         → inferred openai
deepseek:deepseek-chat                → deepseek
minimax:MiniMax-M2                    → minimax
openrouter:openai/gpt-6.2-astra       → openrouter
ollama:llama3.3                       → local runtime
openai-compatible:my-finetune:7b     → any compatible endpoint
```

The catalog in `packages/agents/src/llm/catalog.ts` holds defaults. It is not a
whitelist: an unknown provider id works as long as a base URL and key are supplied.

## 7. Workflows and background work

n8n is the automation execution engine, not the backend. The API owns business logic
and data. n8n is invoked through named workflows with stable webhook paths, defined in
`packages/workflows/src/definitions.ts`:

| Workflow | Queue | Purpose |
| --- | --- | --- |
| `daily_content_dispatch` | publishing | Enqueue due content per platform |
| `nightly_analytics_pull` | analytics | Pull platform metrics into snapshots |
| `campaign_optimization_cycle` | agent-runs | Propose budget changes for approval |
| `approval_escalation` | approvals | Notify approvers of ageing requests |

Redis backs BullMQ queues. Every job payload carries the tenant context so workers
enforce tenant scope without ambient state.

## 8. Approval and guardrails

Three independent controls sit between an agent and a spend:

- **Policy**: an allow list, a deny list and a require-approval list per agent.
  Deny always wins.
- **Guardrails**: maximum actions per day and maximum spend per day per agent.
  Checked before the provider is contacted.
- **Approvals**: publish, campaign creation, budget change and messaging tools require
  a human decision. The decision is recorded in `approval_requests` and every state
  change is written to `audit_log`.

## 9. Observability

- Structured JSON logs via pino, with secret redaction on token, key and cookie paths.
- Prometheus metrics at `/metrics`, protected by `METRICS_AUTH_TOKEN` outside
  development: HTTP latency, agent run outcomes, tool call outcomes, provider latency,
  queue depth.
- `/health` is liveness. `/ready` checks the database and n8n.
- `audit_log` is append-only for tenant users and records actor, action and target.

## 10. Error handling

`packages/shared/src/errors.ts` defines the taxonomy. `AppError` carries a stable code,
an HTTP status, a retryability flag and an `expose` flag that suppresses internal
messages from clients. Provider failures become `IntegrationError` with the provider
recorded. The API maps `ZodError` to a 422 with per-field issues and everything else
through `toAppError`.

## 11. What is not built yet

Stated plainly so nobody assumes otherwise:

- Agent specifications are registered with their tools and policies, but no agent
  performs its full marketing workflow yet.
- Provider adapters are unverified against live APIs. The `verificationStatus` field
  on every adapter says `unverified` until a live test exists.
- OAuth callbacks are implemented (single-use state, PKCE, encrypted token storage,
  refresh, connection check) but every provider is still `unverified` until it is run
  against a real account.
- Media generation and storage are not implemented.
- No external integration has been tested against a real provider.
