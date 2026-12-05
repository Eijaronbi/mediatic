# mediatic deployment

## Environments

Three environments are supported, selected by `APP_ENV`:

| Environment | `APP_ENV` | Notes |
| --- | --- | --- |
| Development | `development` | Pretty logs, relaxed rules, local containers |
| Staging | `staging` | Production-like. Separate Supabase, Redis and n8n |
| Production | `production` | Pretty logs rejected, secrets required, metrics token required |

`APP_ENV=staging` and `APP_ENV=production` enforce the same startup rules: encryption
key present, `LOG_PRETTY=false`, `N8N_API_KEY` present, metrics token present, and a
32-byte encryption key.

## Build

```bash
pnpm install --frozen-lockfile
pnpm build
```

Requires Node 22 or newer. Turbo builds packages in dependency order and emits:

- `packages/*/dist/index.js` — each package is bundled with its dependencies left
  external, so the published artifact is self-contained but still resolves its
  dependencies from `node_modules` at runtime
- `apps/api/dist/server.js` — a single self-contained bundle
- `apps/web/dist/` — static assets served by nginx

## Container images

```bash
docker build -f infrastructure/deployment/Dockerfile.api -t mediatic-api:latest .
docker build -f infrastructure/deployment/Dockerfile.web -t mediatic-web:latest .
```

The API image runs as a non-root user and starts with `node dist/server.js`. The web
image is served by nginx with SPA fallback and immutable asset caching.

Both images are built on `node:22-alpine`. Node 20 is not supported: the Supabase
client needs the native WebSocket implementation that ships with Node 22.

The web bundle reads its API and Supabase addresses at build time, so those values are
passed as build arguments:

```bash
docker build -f infrastructure/deployment/Dockerfile.web -t mediatic-web:latest \
  --build-arg VITE_API_BASE_URL=https://api.example.com \
  --build-arg VITE_SUPABASE_URL=https://example.supabase.co \
  --build-arg VITE_SUPABASE_ANON_KEY=... .
```

## Required secrets

Store these in the platform secret manager. Never bake them into images.

| Secret | Used by |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | API, web |
| `SUPABASE_DB_URL` | Migrations |
| `ENCRYPTION_KEY` | Token encryption at rest |
| `REDIS_URL` | Queues |
| `N8N_API_KEY` | Workflow administration |
| `AI_PROVIDER_*_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_AI_API_KEY` | Agents |
| `METRICS_AUTH_TOKEN` | Metrics endpoint |

Platform credentials for direct provider APIs (Meta app, Google Ads developer token,
TikTok app) are configured the same way.

## Database migrations

Run migrations as a separate release step before the new application version starts:

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 \
  -f packages/database/migrations/0001_extensions_and_types.sql \
  -f packages/database/migrations/0002_core_schema.sql \
  -f packages/database/migrations/0003_row_level_security.sql \
  -f packages/database/migrations/0004_indexes_triggers_grants.sql \
  -f packages/database/migrations/0005_oauth_connections.sql
```

Migrations are additive. Never edit an applied migration; add a new numbered file.

Apply them in filename order and stop on the first error:

```bash
for file in packages/database/migrations/*.sql; do
  psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$file"
done
```

To rehearse the migration set and the tenant-isolation guarantees before they reach
staging, run the local verification:

```bash
./scripts/verify-infrastructure.sh
```

## OAuth deployment contract

Every direct provider connects through one callback route:

```
GET /v1/integrations/oauth/callback
```

The route must be publicly reachable over HTTPS, because the provider
redirects the tenant's browser to it with the authorization code. Register
`https://<your-api-host>/v1/integrations/oauth/callback` as the redirect URI
of every provider application.

The state issued by `POST /v1/tenants/<tenantId>/integrations` is single use
and expires after 10 minutes. While the authorization is in flight the PKCE
code verifier and the encrypted refresh token live on the connection row, so
migration `0005_oauth_connections.sql` must be applied before any account is
connected. The compose stack's `migrate` service applies every file in
`packages/database/migrations` in filename order, so it is already applied
there; a production release runs the migrations before the new version
starts.

When the tenant returns from the provider, confirm the connection with the
console's **Check** button, or call the endpoint directly:

```bash
curl -X POST "https://<your-api-host>/v1/tenants/<tenantId>/integrations/<connectionId>/verify" \
  -H "Authorization: Bearer $TOKEN"
```

A deployment without provider credentials still boots and serves the console.
A provider only becomes "ready" once its variables are present, and
`GET /v1/integrations/catalog` exposes that state as `configured` and
`missingEnv` for every provider.

Before a release, check what is still missing:

```bash
node scripts/preflight.mjs           # variables only
node scripts/preflight.mjs --probe   # variables plus live reachability checks
node scripts/preflight.mjs --json    # machine readable report
```

The script reads the repository `.env` file — values already exported in the
shell win over it — and never prints a secret value. It exits 1 when a
required variable is missing or a probe fails.

## Releases

1. Build and publish images with an immutable tag.
2. Apply migrations.
3. Deploy the API, wait for `/ready` to return 200.
4. Deploy the web bundle.
5. Watch `mediatic_agent_runs_total`, `mediatic_tool_calls_total` and the 5xx rate.

Rollback is a redeploy of the previous image tag. Migrations are additive so rollback
does not require schema changes.

## n8n

n8n runs as a separate service with its own database and its own encryption key
(`N8N_ENCRYPTION_KEY`). The workflow catalogue lives in
`packages/workflows/src/definitions.ts` and is the single source of truth for both
the API and n8n.

Generate the n8n workflow files from those definitions, import them, publish them
and verify every webhook path:

```bash
node scripts/generate-n8n-workflows.mjs
bash scripts/import-n8n-workflows.sh
```

The import script removes previously imported Mediatic workflows, imports the
generated files, registers the webhook routes, restarts n8n, publishes the
workflows so the running instance registers their triggers, and then posts to each
webhook path to prove it answers. It also compares the generated paths against
`GET /v1/workflows` and fails on drift, so the API and n8n can never disagree
silently.

An inactive workflow means the corresponding automation silently does nothing, so
the import step is a release checklist item alongside the API and web deploys.

## Monitoring

`infrastructure/monitoring/prometheus.yml` scrapes the API. The metrics endpoint
requires `METRICS_AUTH_TOKEN` outside development, so Prometheus must authenticate
with it: the `metrics-token-init` service writes the token into a shared volume and
Prometheus reads it through `bearer_token_file`. Without that, the scrape target
reports `down` even though the API is healthy.

Alert rules in `infrastructure/monitoring/alerts.yml` cover:

- API 5xx rate above 5% for 10 minutes
- p95 request latency above 2 seconds
- Agent run failures
- Queue backlog above 500 jobs

Route API logs and traces to the collector at `OTEL_EXPORTER_OTLP_ENDPOINT`, and errors
to `SENTRY_DSN` when configured.

## Scaling

- API is stateless. Scale horizontally behind a load balancer; no sticky sessions are
  needed.
- Workers are separate processes consuming the same BullMQ queues. Scale them
  independently from the HTTP tier.
- Redis and Postgres are managed services in production. The bundled containers are
  for development only.
- Provider calls are the main latency source. `packages/integrations/src/http.ts`
  applies a 20 second timeout and exponential backoff on retryable status codes.
