# Import bundle

Everything needed to put mediatic in production, in one place.

```
deploy/
  README.md          this file
  vercel.json        the Vercel project configuration (identical to the repository root copy)
  env.example        the environment variables for Vercel and for n8n
  n8n/
    ads_pipeline.json         the end-to-end advertising pipeline
    account_connection.json   third-party account connection and verification
```

The canonical copies live in the repository:

| File | Canonical location |
| --- | --- |
| Vercel config | `vercel.json` (repository root) |
| n8n workflows | `infrastructure/n8n/workflows/` |
| Deployment guide | `docs/VERCEL.md` |
| Vercel services notes | `docs/VERCEL-SERVICES.txt` |

---

## 1. Vercel (the console and the site)

1. Push the repository is already public: `https://github.com/Eijaronbi/mediatic`.
2. In Vercel: **Add New → Project → Import** the repository.
3. Project settings:

| Setting | Value |
| --- | --- |
| Root directory | *(leave empty — the repository root)* |
| Framework preset | Other |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm --filter @mediatic/web build` |
| Output directory | `apps/web/dist` |
| Node version | 22 (from `engines` in `package.json`) |

`vercel.json` already declares the install command, build command, output directory, the
`/config.json` → `/api/config` rewrite, the SPA fallback and the security headers, so Vercel picks
them up automatically.

4. Environment variables (Production and Preview):

```
PUBLIC_API_BASE_URL=https://<your-api-host>
PUBLIC_SUPABASE_URL=https://<project>.supabase.co
PUBLIC_SUPABASE_ANON_KEY=<the publishable anon key>
PUBLIC_THEME=system
```

5. The API must accept the browser's origin. On the API deployment set:

```
ALLOWED_ORIGINS=https://<your-project>.vercel.app
```

Without it the console loads but every API call fails with a CORS error.

6. Deploy. Check:

```bash
curl -fsS https://<your-project>.vercel.app/config.json | jq .
curl -fsSI https://<your-project>.vercel.app/console/overview
```

---

## 2. n8n (the two workflows)

The workflows are standard n8n workflow JSON files. Import them with the CLI (recommended) or by
dragging them into the editor.

```bash
# in the repository
bash scripts/import-n8n-workflows.sh
```

That script removes the previously imported mediatic workflows, imports every file in
`infrastructure/n8n/workflows`, registers the webhook routes, publishes the workflows so the
running instance registers their triggers, checks the API catalogue against the files and calls
every webhook to prove it answers.

If you import by hand:

1. **Workflows → Import from File** → `deploy/n8n/ads_pipeline.json` and
   `deploy/n8n/account_connection.json`.
2. Set the n8n variables (below).
3. **Publish** both workflows — a webhook only registers while the workflow is published and the
   server is running.

### n8n variables

| Variable | Used by | Value |
| --- | --- | --- |
| `MEDIATIC_API_URL` | both | Base URL of the mediatic API, e.g. `https://api.example.com` |
| `MEDIATIC_TOKEN` | both | A tenant-scoped access token for the platform calls |
| `MEDIATIC_TENANT_ID` | `ads_pipeline` (hourly trigger) | The tenant the scheduled run belongs to |
| `MEDIATIC_BUDGET_CAP` | `ads_pipeline` | Default daily budget cap in the account currency |
| `META_ACCESS_TOKEN` | `account_connection` | Optional — the independent Meta check |
| `GOOGLE_ACCESS_TOKEN` | `account_connection` | Optional — the independent Google Ads check |
| `TIKTOK_ACCESS_TOKEN` | `account_connection` | Optional — the independent TikTok check |
| `LINKEDIN_ACCESS_TOKEN` | `account_connection` | Optional — the independent LinkedIn check |

The workflow payloads carry the tenant id, so a webhook call can target a specific business:

```bash
curl -X POST https://<n8n-host>/webhook/mediatic/pipeline/ads \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"<uuid>","objective":"launch the spring offer","budgetCap":250,"channels":"meta,google"}'

curl -X POST https://<n8n-host>/webhook/mediatic/integrations/connect \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"<uuid>","provider":"meta","platform":"meta","connectionId":"primary"}'
```

---

## 3. What each workflow does

| Workflow | Path | Uses |
| --- | --- | --- |
| `ads_pipeline` | `POST /webhook/mediatic/pipeline/ads` (+ hourly trigger) | Only the mediatic platform API: strategist → researcher → copywriter → designer → approval check → publisher → media buyer → optimizer → analyst |
| `account_connection` | `POST /webhook/mediatic/integrations/connect` | The mediatic API for the OAuth flow, custody and verification, plus the platforms' own APIs (Meta Graph, Google Ads, TikTok, LinkedIn) as an independent account check |

mediatic keeps the tokens: n8n never receives them. The direct platform calls in
`account_connection` are read-only identity checks and are optional.

---

## 4. n8n's own social nodes vs the mediatic API

n8n 3.4.3 ships native nodes for **Facebook**, **Facebook Lead Ads**, **LinkedIn**, **Twitter/X**,
**Reddit**, **WhatsApp**, plus **HubSpot**, **Mailchimp**, **Shopify**, **WordPress**,
**Telegram** and **Discord**.

| Capability | n8n native node | mediatic API |
| --- | --- | --- |
| Publish an organic post (Facebook, LinkedIn, X, Reddit, WhatsApp) | yes | yes, with an approval gate |
| Instagram, TikTok, Pinterest, Snapchat, YouTube publishing | community node or HTTP Request | yes, direct platform APIs |
| Read post insights | limited | yes, per channel |
| Create and manage ad campaigns, audiences, budgets | no (Facebook's node uses page tokens, not Marketing API tokens) | yes, Google Ads, Meta Ads, TikTok Ads, Pinterest Ads, Snapchat Ads, YouTube Ads |
| Token custody, refresh, PKCE, approval gates, audit trail | no | yes |
| Per-tenant isolation and spend guardrails | no | yes |

**Recommendation:** keep mediatic as the system of record — it holds the credentials, enforces the
budget, gates every publish and writes the audit trail. Use n8n for what it is good at: schedules,
webhooks, retries and glue. If you want n8n to publish organic content directly, add its native
social nodes as a second publishing path and keep the approval decision in mediatic.

---

## 5. What is not in this bundle

- The database, Redis, n8n and the API itself: they stay on your own machines or your own cloud.
  Vercel hosts the console tier only (unless you move to hosted Supabase + Upstash Redis and adopt
  the services setup in `docs/VERCEL-SERVICES.txt`).
- Provider API keys and OAuth client secrets: they belong in the API deployment's environment, never
  in the browser and never in this repository.
