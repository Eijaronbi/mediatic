# Import bundle

Everything needed to put mediatic in production, in one place.

```
deploy/
  README.md          this file
  vercel.json        the Vercel project configuration (identical to the repository root copy)
  env.example        the environment variables for Vercel and for n8n
  n8n/
    ads_pipeline.json              the end-to-end advertising pipeline (mediatic API)
    account_connection.json        third-party account connection and verification (mediatic API)
    plug_and_play_growth.json      the sellable, plug-and-play content + ads workflow
    plug_and_play_accounts.json    the sellable, plug-and-play account connection workflow
```

Two families of workflows live here:

- **mediatic workflows** (`ads_pipeline`, `account_connection`) call the mediatic platform API.
  mediatic holds the credentials, the budgets and the approval gates.
- **plug-and-play workflows** (`plug_and_play_growth`, `plug_and_play_accounts`) run entirely on
  the customer's own n8n with their own credentials. Nothing is sent to mediatic. These are the
  ones you sell as standalone workflows.

The canonical copies live in the repository:

| File | Canonical location |
| --- | --- |
| Vercel config | `vercel.json` (repository root) |
| n8n workflows (mediatic) | `infrastructure/n8n/workflows/` |
| n8n workflows (plug-and-play) | `infrastructure/n8n/plug-and-play/` |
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

## 3. The plug-and-play workflows (the ones you sell)

These two need **no mediatic account and no mediatic server**. The customer imports the file into
their own n8n, connects their own accounts, and everything runs on their side. That is what makes
them plug-and-play: no platform key from us, no callback to our API, no per-seat fee for us.

### `plug_and_play_growth` — content + ads, start to finish

| Step | Node | What the customer connects |
| --- | --- | --- |
| Brief | Form Trigger + Schedule Trigger | nothing — they fill in a form or let it run daily at 09:00 |
| Copy | OpenAI node | an OpenAI credential (or they swap the model) |
| Approval | Slack / Email + Wait node | a Slack channel or an email account; the approver follows the resume link |
| Publish | **Facebook, LinkedIn, Twitter/X, Reddit** native nodes | the customer's own account credentials |
| Ads | HTTP Request + OAuth2 credential | a Meta Ads OAuth2 credential and a Google Ads OAuth2 credential |
| Report | Google Sheets + Slack (both optional) | a sheet and/or a channel |

The approval gate is a hard stop: nothing is published until the approver opens the resume link and
answers yes. The ads calls create campaigns in `PAUSED` with the budget cap from the brief, so
money never moves before a human looks at it.

### `plug_and_play_accounts` — connect and check the accounts

A Form Trigger asks which account to check, a Switch routes to that provider, and the workflow
calls the provider's own API with the customer's OAuth2 credential to list what they can actually
post or spend against. Results go to a sheet, an email or Slack.

| Provider | How it is checked | Node used |
| --- | --- | --- |
| Meta ads | `GET /v21.0/me/adaccounts` | HTTP Request + OAuth2 |
| Google Ads | `customers:searchStream` | HTTP Request + OAuth2 |
| TikTok ads | `GET /v2/advertiser/info/` | HTTP Request + OAuth2 |
| LinkedIn | `GET /v2/organizationAcls` | HTTP Request + OAuth2 |
| X (Twitter) | `GET /2/users/me` | HTTP Request + OAuth2 |
| Facebook pages | `GET /v21.0/me/accounts` | HTTP Request + OAuth2 |

### n8n variables for the plug-and-play workflows

| Variable | Used by | Value |
| --- | --- | --- |
| `SLACK_CHANNEL_ID` | both | The channel that receives approvals and reports |
| `FROM_EMAIL` | both | The sender for approval emails |
| `APPROVAL_EMAIL` | both | Who receives the approval request and the account list |
| `GOOGLE_SHEET_ID` | both | The sheet that logs what was published (optional) |
| `GOOGLE_SHEET_NAME` | both | The tab name (default `Log` / `Accounts`) |
| `REDDIT_SUBREDDIT` | `plug_and_play_growth` | The subreddit to post in |
| `META_AD_ACCOUNT_ID` | `plug_and_play_growth` | The `act_...` id used when creating the Meta campaign |
| `GOOGLE_ADS_CUSTOMER_ID` | both | The Google Ads customer id, without dashes |
| `TIKTOK_ADVERTISER_ID` | `plug_and_play_accounts` | The TikTok advertiser id |
| `LINKEDIN_ORG_ID` | `plug_and_play_accounts` | The LinkedIn organisation id |
| `DEFAULT_PRODUCT` / `DEFAULT_AUDIENCE` / `DEFAULT_OFFER` / `DEFAULT_LINK` / `DEFAULT_IMAGE_URL` / `DEFAULT_DAILY_BUDGET` / `DEFAULT_CHANNELS` | `plug_and_play_growth` | Defaults for the scheduled run |

Credentials the customer adds in n8n (**Credentials → New → OAuth2 / API / OpenAI / Slack / SMTP /
Google Sheets**), never in the workflow file:

| Credential name used in the file | What it is |
| --- | --- |
| `Meta ads OAuth2` | Meta Marketing API, for ad accounts and campaigns |
| `Google Ads OAuth2` | Google Ads API, for customer and campaign calls |
| `TikTok OAuth2` | TikTok Marketing API |
| `LinkedIn OAuth2` | LinkedIn API |
| `X OAuth2` | X API v2 |
| OpenAI, Slack, SMTP, Google Sheets | the standard n8n credentials |

### Selling them

The file is the product: `deploy/n8n/plug_and_play_growth.json`. The customer imports it, connects
credentials, fills in the form and approves the first post. There is no account to create with us
and no server of ours in the path — which is also why it cannot break when our API is down.

---

## 4. What each workflow does

| Workflow | Path | Uses |
| --- | --- | --- |
| `ads_pipeline` | `POST /webhook/mediatic/pipeline/ads` (+ hourly trigger) | Only the mediatic platform API: strategist → researcher → copywriter → designer → approval check → publisher → media buyer → optimizer → analyst |
| `account_connection` | `POST /webhook/mediatic/integrations/connect` | The mediatic API for the OAuth flow, custody and verification, plus the platforms' own APIs (Meta Graph, Google Ads, TikTok, LinkedIn) as an independent account check |
| `plug_and_play_growth` | Form Trigger + Schedule Trigger | The customer's own n8n and their own credentials. Nothing calls mediatic. |
| `plug_and_play_accounts` | Form Trigger | The customer's own n8n and their own credentials. Nothing calls mediatic. |

mediatic keeps the tokens: n8n never receives them. The direct platform calls in
`account_connection` are read-only identity checks and are optional.

---

## 5. n8n's own social nodes vs the mediatic API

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

## 6. What is not in this bundle

- The database, Redis, n8n and the API itself: they stay on your own machines or your own cloud.
  Vercel hosts the console tier only (unless you move to hosted Supabase + Upstash Redis and adopt
  the services setup in `docs/VERCEL-SERVICES.txt`).
- Provider API keys and OAuth client secrets: they belong in the API deployment's environment, never
  in the browser and never in this repository.
