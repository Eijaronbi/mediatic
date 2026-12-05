# mediatic setup

## Prerequisites

- Node.js 22 or newer (see `.nvmrc`). `@supabase/supabase-js` requires Node 22+
  for its native WebSocket implementation, so the API cannot start on Node 20.
- pnpm 10 (Corepack is enabled by the Dockerfiles; locally run `corepack enable`)
- Supabase project, or the bundled local Supabase CLI
- Optional: Docker for the local stack

## 1. Install

```bash
cd mediatic
pnpm install
```

## 2. Configure the environment

```bash
cp .env.example .env
```

Minimum required values:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Public anon key used by the browser client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key used by the API |
| `ENCRYPTION_KEY` | 32-byte base64 key for token encryption |

Generate the encryption key once and store it in the deployment secret manager:

```bash
openssl rand -base64 32
```

Without `ENCRYPTION_KEY` the API still starts in development, but provider tokens
cannot be encrypted or decrypted.

### Model providers

At least one model backend is needed before an agent can run.

```bash
# Native providers
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...
GOOGLE_AI_API_KEY=...

# Any OpenAI-compatible vendor
AI_PROVIDER_DEEPSEEK_API_KEY=...
AI_PROVIDER_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
AI_PROVIDER_DEEPSEEK_MODEL=deepseek-chat

AI_PROVIDER_MINIMAX_API_KEY=...
AI_PROVIDER_MINIMAX_BASE_URL=https://api.minimax.io/v1
AI_PROVIDER_MINIMAX_MODEL=MiniMax-M2
```

The `AI_PROVIDER_<ID>_*` convention means a new vendor needs no code change. See
`docs/ARCHITECTURE.md` section 6.

## 3. Database

Migrations live in `packages/database/migrations` and run in filename order.

With the Supabase CLI:

```bash
pnpm --filter @mediatic/database db:push
```

Or against a local PostgreSQL instance:

```bash
for file in packages/database/migrations/*.sql; do
  psql "$SUPABASE_DB_URL" -f "$file"
done
```

The migrations create the enums, tables, indexes, triggers, row level security policies
and the membership helper functions. The helper functions are created after the
`memberships` table on purpose: PostgreSQL validates SQL function bodies when they are
created, so a function that reads `public.memberships` cannot be defined before that
table exists.

To apply the migrations and prove tenant isolation against a throwaway PostgreSQL
container, with no Supabase account needed:

```bash
./scripts/verify-infrastructure.sh
```

That script starts PostgreSQL, applies the migrations, and then runs
`packages/database/testing/rls_isolation.sql`, which creates two unrelated tenants and
asserts that a member of one can never read, write or delete the other's rows.

## 4. Run locally

```bash
pnpm dev
```

- API: http://localhost:4000
- Web: http://localhost:5173
- Metrics: http://localhost:4000/metrics
- Readiness: http://localhost:4000/ready

The web app needs its own environment file:

```bash
cat > apps/web/.env.local <<'EOF'
VITE_API_BASE_URL=http://localhost:4000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
EOF
```

## 5. Local infrastructure with Docker

The compose stack starts PostgreSQL, Redis, n8n, the API, the web container,
Prometheus and Grafana:

```bash
cp .env.example .env    # then fill in the values below
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

Update `.env` so `SUPABASE_DB_URL`, `REDIS_URL` and the n8n URLs point at the service
names rather than localhost:

```dotenv
SUPABASE_DB_URL=postgresql://postgres:postgres@postgres:5432/mediatic
REDIS_URL=redis://redis:6379
N8N_BASE_URL=http://n8n:5678
N8N_WEBHOOK_BASE_URL=http://n8n:5678/webhook
```

n8n gets its own database, created automatically by the one-shot `db-init` service
before n8n starts. It is idempotent, so repeated `up` runs are safe.

Every host port can be moved if the default is already taken. Compose reads these
from the shell environment or from `infrastructure/docker/.env`, not from the root
`.env` — the root `.env` is passed to the containers through `env_file`, while these
values are used to build the published port mappings:

| Variable | Default | Service |
| --- | --- | --- |
| `POSTGRES_PORT` | 54322 | PostgreSQL |
| `REDIS_PORT` | 6379 | Redis |
| `N8N_PORT` | 5678 | n8n |
| `API_PORT` | 4000 | API |
| `WEB_PORT` | 5173 | Web |
| `PROMETHEUS_PORT` | 9090 | Prometheus |
| `GRAFANA_PORT` | 3000 | Grafana |

Prometheus scrapes the API's `/metrics` endpoint, which is protected by
`METRICS_AUTH_TOKEN`. The `metrics-token-init` service writes that token into a shared
volume so Prometheus can authenticate with it.

## 6. Verify the scaffold

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Then confirm the API starts and reports healthy:

```bash
curl http://localhost:4000/health
curl http://localhost:4000/ready
```

Two scripts verify the parts that a unit test cannot cover:

```bash
./scripts/verify-infrastructure.sh   # migrations + tenant isolation on real PostgreSQL
./scripts/verify-queues.sh           # BullMQ round trip on a real Redis
```

Both create their own container, run the checks and clean up afterwards.

With the full Compose stack running, import the workflow catalogue into n8n so the
automation triggers have something to fire, and verify the site against the API
through the web origin:

```bash
node scripts/generate-n8n-workflows.mjs   # definitions -> n8n workflow files
bash scripts/import-n8n-workflows.sh       # import, publish, verify every webhook
bash scripts/verify-web-connections.sh     # site -> API -> identity, end to end
```

## 7. What to try first

1. Open the web app. The Agents tab lists the registered agents.
2. The Integrations tab lists every adapter with its tier and capability set.
3. The Workflows tab lists the n8n automations.
4. Create a tenant through the API to confirm the database path works:

```bash
TOKEN="<supabase access token>"
curl -X POST http://localhost:4000/v1/tenants \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Acme Media","slug":"acme-media"}'
```

## Plug-and-play go-live checklist

The console's Integrations screen lists every provider with a readiness badge
and, for the providers that are not ready, the exact environment variables
still missing. The preflight script reports the same list on the command line,
which is the quicker way to check a deployment before opening the console:

```bash
node scripts/preflight.mjs           # aligned table of what is missing
node scripts/preflight.mjs --probe   # the same, plus live reachability checks
node scripts/preflight.mjs --json    # machine readable report
```

The script reads the repository `.env` file — values already exported in the
shell win over it — and never prints a secret value, only the variable name
and a masked presence indicator. It exits 1 when a required variable is
missing or a probe fails.

### Provider environment variables

Every OAuth provider uses the same callback route, so the redirect URI to
register in the provider's console is always:

```
https://<your-api-host>/v1/integrations/oauth/callback
```

| Provider | Environment variables | OAuth redirect URI to register | Notes |
| --- | --- | --- | --- |
| Meta (Facebook / Instagram) | `META_APP_ID`, `META_APP_SECRET`; optional `META_GRAPH_VERSION`, `META_AD_ACCOUNT_ID` | `https://<your-api-host>/v1/integrations/oauth/callback` | Create a Business app, add the Facebook Login product, request the pages and ads permissions, then paste the ad account id as the connection reference. App Review and Advanced Access gate the ads and Instagram scopes |
| Google Ads | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`; optional `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | `https://<your-api-host>/v1/integrations/oauth/callback` | The developer token is issued by a Google Ads manager account, and Standard access is granted by manual audit. The token is also read on every Ads call |
| YouTube | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | `https://<your-api-host>/v1/integrations/oauth/callback` | YouTube shares the Google OAuth client, so it uses the same variables and the same callback. The tenant authorizes at Google, and the Data API has to be enabled in the Google Cloud project |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | `https://<your-api-host>/v1/integrations/oauth/callback` | Register the app, request the `video.publish` and `video.upload` scopes, and pass the app audit before public posting |
| LinkedIn | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`; optional `LINKEDIN_ORGANIZATION_ID` | `https://<your-api-host>/v1/integrations/oauth/callback` | Community Management access covers organic publishing, Marketing Developer Platform access covers advertising |
| X | `X_API_KEY`, `X_API_SECRET`; optional `X_BEARER_TOKEN` | `https://<your-api-host>/v1/integrations/oauth/callback` | No approval gate, X charges pay-per-usage credits |
| Pinterest | `PINTEREST_APP_ID`, `PINTEREST_APP_SECRET` | `https://<your-api-host>/v1/integrations/oauth/callback` | App review applies, and the advertising endpoints depend on the access tier |
| Reddit | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | `https://<your-api-host>/v1/integrations/oauth/callback` | Commercial use requires a separate agreement with Reddit |
| Snapchat | `SNAP_CLIENT_ID`, `SNAP_CLIENT_SECRET` | `https://<your-api-host>/v1/integrations/oauth/callback` | Apply for Ads API access before the tokens can be used |
| Ayrshare | `AYRSHARE_API_KEY` | None | The tenant pastes the key in the console and it is encrypted at rest |
| Upload-Post | `UPLOAD_POST_API_KEY` | None | The tenant pastes the key in the console and it is encrypted at rest |
| WhatsApp | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_ACCESS_TOKEN` | None | The tenant pastes the key in the console and it is encrypted at rest. The connection reference is the WhatsApp phone number id, and phone number verification and approved templates are still required |
| Nango | `NANGO_SECRET_KEY`; optional `NANGO_INTEGRATION_ID` | None | Connections are created in the Nango portal and referenced by connection id |

### API-key providers

Ayrshare, Upload-Post and WhatsApp are API-key providers. The tenant pastes
the key into the console's connect form, and the API stores it encrypted at
rest with AES-256-GCM using `ENCRYPTION_KEY` — no redirect URI has to be
registered with any provider, and no deployment credential is needed for the
tenant to connect. The deployment-level `WHATSAPP_*` values are optional
hints, not a precondition for connecting.

YouTube appears in the OAuth table because the YouTube descriptor in
`packages/integrations/src/direct/platforms.ts` uses the Google OAuth client
(`client: "google"`), so it authorizes through Google and returns to the same
callback route. The repository defines no `YOUTUBE_API_KEY`.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Invalid configuration` on start | Missing required variable | Read the error list; every issue is named |
| `ENCRYPTION_KEY must be 32 bytes` | Key is not 32 bytes base64 | Regenerate with `openssl rand -base64 32` |
| `n8n is not configured` | `N8N_BASE_URL` missing | Set it in `.env` |
| `/ready` reports `database: false` | Supabase unreachable | Check `SUPABASE_URL` and network access |
| Web app shows "Supabase not configured" | `VITE_` variables missing | Create `apps/web/.env.local` |
| Container exits with "native WebSocket not found" | Image built on Node 20 | Use Node 22+ (`node:22-alpine` in the Dockerfiles) |
| n8n restarts with "database n8n does not exist" | `db-init` did not run | `docker compose up -d db-init`, then restart n8n |
| Prometheus target shows `down` | Token mismatch or missing | Check that `METRICS_AUTH_TOKEN` is set in `.env` and that `metrics-token-init` has run |
