# mediatic

**AI Marketing and Advertising Operating System**

A multi-tenant SaaS platform where businesses and marketing agencies connect their social and
advertising accounts, then deploy specialised AI agents that run the whole marketing lifecycle —
research, strategy, content creation, publishing, paid advertising, analytics and optimisation.

mediatic operates from Nigeria. Its customers are international.

> The parts that usually go missing in agent demos are the parts this repository is built around:
> tenancy, credential custody, human approval gates, audit trails, and a single command that tells
> an operator exactly what is still missing before the platform can talk to a provider.

| | |
| --- | --- |
| **Status** | Production scaffolding complete — typecheck, lint, 61/61 tests and build green |
| **Stack** | Node 22 · pnpm 10 · Turborepo · React 18 + Vite 5 · Fastify · Postgres 16 · Redis · n8n 3.4.3 · nginx · Prometheus · Grafana |
| **Packages** | 2 applications + 6 shared packages, 8 in total |
| **Integrations** | 10 direct provider adapters + 3 aggregators/fallbacks (13 in the catalogue) |
| **Agents** | 7 registered agents with policies, guards and approval gates |
| **Workflows** | 4 definitions rendered into n8n workflows from a single source of truth |
| **Database** | 7 migrations · 19 tables · 36 row level security policies · 43 indexes |
| **Docs** | [HTML README](./README.html) · [Setup](./docs/SETUP.md) · [Deployment](./docs/DEPLOYMENT.md) · [Vercel](./docs/VERCEL.md) · [Architecture](./docs/ARCHITECTURE.md) · [Security](./docs/SECURITY.md) · [Website report](./docs/WEBSITE_REPORT.html) |

---

## Quick start

The repository is self-contained: the database, the identity provider, the automation runtime and
the monitoring stack all run locally. No external service is needed to start the platform, the
console or the verification suite.

```bash
git clone https://github.com/Eijaronbi/mediatic.git
cd mediatic
pnpm install

# 1. Generate local secrets, the local identity provider keys and the demo operator.
node scripts/dev-env.mjs

# 2. Start the stack: database, migrations, API, console, n8n, Prometheus, Grafana.
docker compose -f infrastructure/docker/docker-compose.yml \
  --env-file infrastructure/docker/.env --env-file .env up -d

# 3. Prove it works.
bash scripts/verify-infrastructure.sh
bash scripts/verify-web-connections.sh

# 4. Open the console at http://localhost:5173/#/console
```

The generated environment prints the sign-in details. The local operator is
`operator@mediatic.local` with the password `mediatic-dev-password`, and the sign-in screen
offers a **Fill the demo account** button when the deployment publishes one.

**Requirements:** Node.js 22+, pnpm 10, Docker with Compose.

---

## Repository map

```
apps/
  api/        Fastify service — REST surface, auth, metrics, integrations, approvals
  web/        React + Vite — marketing site and operator console
packages/
  config/      environment contract, validation, provider readiness
  database/    migrations, RLS policies, grants, scoped Supabase clients
  integrations/provider adapters, OAuth engine, credential custody
  agents/      agent registry, planner, executor, guards
  workflows/   workflow definitions rendered into n8n workflows
  shared/      error contract, tool policy, shared types
infrastructure/
  docker/      compose stack and environment files
  deployment/  Dockerfiles, nginx configuration, web entrypoint
  monitoring/  Prometheus configuration and alert rules
  n8n/         generated workflow definitions
scripts/       environment generation, seeds, workflow generation, verification, preflight
docs/          setup, deployment, architecture, security and reports
```

### Request path

1. The browser reads `/config.json` with `cache: "no-store"` and signs in against the identity
   provider.
2. nginx serves the site, proxies `/api/` to the Fastify service and `/auth/` to the identity
   provider.
3. Fastify validates the session, resolves the tenant, and every query runs through a user-scoped
   client so row level security applies.
4. Tool calls resolve credentials server-side, decrypt them, call the provider, and write an
   audit record with the result.

---

## Plug and play: bring your own keys

Every provider is wired end to end — adapter, OAuth descriptor, scopes, approval gates and the
catalogue entry that reports what is still missing. Nothing needs to be written when a credential
arrives: it is environment variables, plus an application you register with the provider for the
OAuth ones.

```bash
cp .env.example .env
# Fill in what you have. Everything else can stay empty.
node scripts/preflight.mjs --probe
```

```
missing     META_APP_ID                        meta · required to connect accounts
missing     GOOGLE_OAUTH_CLIENT_ID              youtube · required to connect accounts
missing     AYRSHARE_API_KEY                    ayrshare · required to connect accounts

summary: 0 required variable(s) missing, 1/13 providers ready
```

| Provider | Tier | Auth | Environment variables |
| --- | --- | --- | --- |
| Meta (Facebook / Instagram) | direct | OAuth 2.0 | `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_VERSION`, `META_AD_ACCOUNT_ID` |
| Google Ads | direct | OAuth 2.0 + developer token | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN` |
| YouTube | direct | OAuth 2.0 | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` |
| TikTok | direct | OAuth 2.0 | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` |
| LinkedIn | direct | OAuth 2.0 | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_ORGANIZATION_ID` |
| X | direct | API key | `X_API_KEY`, `X_API_SECRET`, `X_BEARER_TOKEN` |
| Pinterest | direct | OAuth 2.0 | `PINTEREST_APP_ID`, `PINTEREST_APP_SECRET` |
| Reddit | direct | OAuth 2.0 | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` |
| Snapchat | direct | OAuth 2.0 | `SNAP_CLIENT_ID`, `SNAP_CLIENT_SECRET` |
| WhatsApp Cloud API | direct | API token | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_ACCESS_TOKEN` |
| Ayrshare | aggregator | API key | `AYRSHARE_API_KEY` |
| Upload-Post | aggregator | API key | `UPLOAD_POST_API_KEY` |
| Nango | fallback | API key + integration | `NANGO_SECRET_KEY`, `NANGO_INTEGRATION_ID` |

### Connecting an OAuth provider

1. Register an application with the provider and point its redirect URI at
   `https://<your-api-host>/v1/integrations/oauth/callback`.
2. Set the provider's client id and secret, plus `OAUTH_REDIRECT_BASE_URL=https://<your-api-host>`.
3. Open the console, choose the provider and press **Connect**.
4. The platform stores the OAuth state as a hash, keeps the PKCE verifier encrypted, and exchanges
   the code server-side. The browser never sees a provider token.

A new authorisation attempt never downgrades a working connection: a failed attempt marks a
pending connection as errored and leaves a connected one untouched.

---

## Configuration

The environment contract lives in `packages/config` and is validated at start-up.
`.env.example` lists every variable; `scripts/preflight.mjs` turns that list into a readiness
report.

| Group | Variables |
| --- | --- |
| Service | `NODE_ENV`, `APP_ENV`, `HOST`, `PORT`, `LOG_LEVEL`, `ALLOWED_ORIGINS` |
| Database | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL` |
| Secrets | `ENCRYPTION_KEY` (provider credential custody), `METRICS_AUTH_TOKEN` |
| OAuth | `OAUTH_REDIRECT_BASE_URL`, `OAUTH_ENDPOINT_OVERRIDES` |
| Models | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_AI_API_KEY` with model and base-url overrides |
| Automation | `REDIS_URL`, `N8N_BASE_URL`, `N8N_WEBHOOK_BASE_URL` |
| Observability | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`, `SENTRY_DSN` |

`.env` is generated locally and ignored by git. Only `.env.example` belongs in the repository.

---

## API surface

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health`, `/ready` | public | Liveness and readiness probes |
| GET | `/v1/agents`, `/v1/workflows` | public | Registries rendered by the site |
| GET | `/v1/integrations/catalog` | public | Provider catalogue; missing variables are only revealed to signed-in operators |
| GET | `/v1/me` | session | Resolves the account and its tenants |
| GET | `/v1/tenants/:id/integrations\|approvals\|agents\|tools\|workspaces` | session | Tenant-scoped reads, filtered by RLS |
| POST | `/v1/tenants/:id/integrations` | session + role | Starts an OAuth flow or stores an API key |
| GET | `/v1/integrations/oauth/callback` | provider | Completes the authorisation code exchange |
| POST | `/v1/tenants/:id/integrations/:id/token\|refresh\|verify` | session + role | Stores, refreshes and verifies a connection |
| POST | `/v1/tenants/:id/approvals/:id/decision` | session | Records a human decision on a gated action |
| POST | `/v1/tenants/:id/agents/:key/runs` | session | Queues an agent run |
| POST | `/v1/tenants/:id/workflows/:key/trigger` | session | Triggers a workflow webhook |
| GET | `/metrics` | bearer token | Prometheus metrics, protected by `METRICS_AUTH_TOKEN` |

---

## Operator console

Hash-routed single page app served from the same nginx instance as the marketing site.

- **Home** — what the agents have been doing, a plain request composer, a getting-started
  checklist and live service status.
- **Your team** — every agent, its job in plain words, and the instruction sheet you can rewrite
  in your own words (saved per tenant, resettable to the default).
- **Connections** — the channels you have connected, the channels you can connect, and one-click
  authorisation.
- **Waiting for you** — the decisions that need a human, with a reason and a full history.
- **Automations** — the routines that run on their own, with manual triggers.
- **Workspace** — your account, appearance and the connection this console is using.

---

## Automation

Workflows are defined once in `packages/workflows` and rendered into n8n workflows, so the
catalogue in the console and the runtime that executes are the same source of truth.

| Workflow | Cadence | Purpose |
| --- | --- | --- |
| `daily_content_dispatch` | daily | Prepares and dispatches the day's content plan |
| `nightly_analytics_pull` | nightly | Pulls channel analytics and updates the reporting store |
| `campaign_optimization_cycle` | scheduled | Runs the optimisation loop over live campaigns |
| `approval_escalation` | event | Escalates approvals that wait past their window |
| `ads_pipeline` | webhook + hourly | The whole advertising pipeline on the mediatic API: strategy → research → creative → approval → publishing → media buying → optimisation → reporting |
| `account_connection` | webhook | Connects a third-party channel account, waits for the owner to authorise, verifies the connection and checks the account against the platform's own API |

```bash
node scripts/generate-n8n-workflows.mjs
bash scripts/import-n8n-workflows.sh
```

> **n8n 3.4.3 note.** Webhooks register when a workflow is published while the server is running.
> Import with `--userId`, then publish with `publish:workflow --id=<id>`, and confirm the route in
> the `webhook_entity` table.

> **Selling the platform as an n8n agent.** `ads_pipeline` and `account_connection` are full n8n
> workflows, not stubs: the first drives the pipeline through the mediatic API, the second drives
> the third-party account connection and verification. Point n8n at them with
> `MEDIATIC_API_URL` and `MEDIATIC_TOKEN`, and the tenant id in the payload.

### The plug-and-play workflows (sold on their own)

Two more workflows live in `infrastructure/n8n/plug-and-play/` and in `deploy/n8n/`. They run
entirely on the customer's own n8n with the customer's own credentials — no mediatic account, no
callback to our API. That is what makes them plug-and-play.

| Workflow | Entry | What it does |
| --- | --- | --- |
| `plug_and_play_growth` | Form Trigger + daily schedule | Writes the post (OpenAI node), asks for approval (Slack or email + a resume link), then publishes through n8n's **native Facebook, LinkedIn, Twitter/X and Reddit nodes** and creates Meta Ads and Google Ads campaigns through OAuth2 HTTP calls in `PAUSED` with the budget cap from the brief |
| `plug_and_play_accounts` | Form Trigger | Checks which account the customer can actually post or spend against, using the provider's own API and their OAuth2 credential, and reports the list to a sheet, an email or Slack |

```bash
# import into any n8n instance
n8n import:workflow --separate --input=deploy/n8n/plug_and_play_growth.json
```

The credentials are added in n8n by the customer, never in the file. The full setup, variable list
and credential table are in [`deploy/README.md`](./deploy/README.md).

---

## Agent instructions and skills

Every agent role carries a default system prompt (written for the business, not the engineer) and a
list of the skills it follows. The owner can rewrite the prompt per tenant in the console
(**Your team**), and the change applies to the next run.

```bash
GET  /v1/tenants/:tenantId/agents/:agentKey/prompt
PUT  /v1/tenants/:tenantId/agents/:agentKey/prompt
POST /v1/tenants/:tenantId/agents/:agentKey/prompt/reset
```

| Role | Skills |
| --- | --- |
| strategist | business-strategist, trend-researcher, pricing-analyst |
| researcher | trend-researcher, last30days, agent-reach |
| copywriter | humanizer, content-creator, social-media-strategist, mediatic-content-creation |
| designer | nano-banana, canvas-design, banner-design, video, mediatic-content-creation |
| publisher | multi-platform-publisher, social-media-strategist, mediatic-content-creation |
| media_buyer | ad-creative-strategist, ppc-campaign-strategist, paid-media-auditor, paid-social-strategist |
| analyst | analytics-reporter, experiment-tracker |
| optimizer | ad-creative-strategist, ppc-campaign-strategist, analytics-reporter |

The content-creation skill is committed in this repository at
[`skills/mediatic-content-creation`](./skills/mediatic-content-creation/SKILL.md): brand research
with Playwright, a deterministic Remotion effects library, render and QC strategy, and the
mediatic publishing path.

---

## Security model

**Tenancy.** Row level security on every tenant table. Requests use a user-scoped client, so RLS
applies to every query. Membership is checked before a tenant context is used. Cross-tenant access
is proven by the isolation test in `scripts/verify-infrastructure.sh`.

**Credential custody.** Provider tokens are encrypted with `ENCRYPTION_KEY`. Secret columns are
selectable by the service role only. OAuth state is stored as a SHA-256 hash and is single use.
The PKCE verifier is stored encrypted and cleared after use. Logs redact tokens, secrets, codes and
state values, including in URLs.

**Authorisation.** Owner, admin and marketer roles can manage connections. API-key providers
cannot use the OAuth token endpoint. Approval gates sit in front of publishing and spending, and
every decision records actor, target and reason.

**Disclosure.** The public catalogue hides which variables a deployment is missing. Provider
identity lives in dedicated columns rather than free-form metadata. Provider error text is
sanitised and truncated before it is shown or logged. The console shows connection state, never the
secret.

---

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the API and the web app with hot reload |
| `pnpm typecheck` | Type checks every workspace package |
| `pnpm lint` | Runs ESLint across the workspace |
| `pnpm test` | Runs the Vitest suite (61 tests, 8 files) |
| `pnpm build` | Builds every package and both applications |
| `node scripts/preflight.mjs --probe` | Lists every missing environment variable and probes the services |
| `bash scripts/verify-infrastructure.sh` | Verifies migrations, tables, policies, indexes and tenant isolation |
| `bash scripts/verify-web-connections.sh` | Exercises the full browser contract through the nginx proxy |
| `node scripts/dev-env.mjs` | Generates local secrets, provider keys and the demo operator |

---

## Stack

| Service | Role | Port |
| --- | --- | --- |
| `web` | nginx serving the site, proxying `/api/` and `/auth/` | 5173 |
| `api` | Fastify REST service | 4000 |
| `postgres` | Postgres 16 with migrations and RLS | 5432 |
| `postgrest` + `supabase-local` | REST gateway and the local identity provider | 3000 / 9999 |
| `redis` | Queue broker for agent runs and workflows | 6379 |
| `n8n` | Automation runtime executing the rendered workflows | 5678 |
| `prometheus` + `grafana` | Metrics collection and dashboards | 9090 / 3001 |

### Deployment

The site and the API are published through runtime configuration, so one image promotes between
environments.

```bash
# web container
PUBLIC_API_BASE_URL=/api
PUBLIC_SUPABASE_URL=/            # same origin, or the hosted provider URL
PUBLIC_SUPABASE_ANON_KEY=<anon key>

# api container
API_BASE_URL=https://<api-host>
OAUTH_REDIRECT_BASE_URL=https://<api-host>
SUPABASE_URL=<provider url>
SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>
ENCRYPTION_KEY=<32 byte base64 key>
```

Apply the migrations on the target database, then verify the deployment with the same scripts used
locally. Full instructions are in [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) and
[docs/SETUP.md](./docs/SETUP.md).

---

## Honest limits

- **Provider calls are unverified until a key exists.** Every provider reports
  `verificationStatus: "unverified"` until it is connected and checked. The adapters, OAuth flow,
  custody and error handling are implemented; the live calls have not been executed against
  production accounts.
- **Agent implementations are foundations.** The agent registry, planner, executor, guards and
  policies are complete and enforced. Individual agent reasoning quality is tuned against real
  customer data as it arrives.
- The local identity provider is a development gateway, not a hosted Supabase project.
- Paid-media campaign creation depends on each platform's current API version.

---

## Contributing

Keep changes inside the package that owns the concern, add a test with every behaviour change, and
keep the gates green before opening a pull request.

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
bash scripts/verify-infrastructure.sh
bash scripts/verify-web-connections.sh
```

Adding a provider means: an adapter in `packages/integrations/src/direct/platforms.ts`, an OAuth
descriptor when the provider uses one, the environment variables in `packages/config`, a catalogue
entry in the registry, a row in `.env.example`, and a test.

---

## Documentation

| Document | Purpose |
| --- | --- |
| [docs/SETUP.md](./docs/SETUP.md) | Go-live checklist, provider by provider |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Deployment contract and migration order |
| [docs/VERCEL.md](./docs/VERCEL.md) | Deploying the console tier to Vercel (web + runtime config function) |
| [skills/mediatic-content-creation/SKILL.md](./skills/mediatic-content-creation/SKILL.md) | The content-creation skill: brand research, Remotion video, render QA, publishing |
| [deploy/README.md](./deploy/README.md) | The import bundle: Vercel project settings, the n8n workflows and the environment variables |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Boundaries, data flow and design decisions |
| [docs/SECURITY.md](./docs/SECURITY.md) | Threat model, grants, custody and redaction |
| [docs/WEBSITE_REPORT.html](./docs/WEBSITE_REPORT.html) | Website and console report with live evidence |
| [index.html](./index.html) | Index of every deliverable in this repository |

---

Built in Nigeria, operated for customers everywhere.
