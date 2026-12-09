# Deploying the console to Vercel

Vercel hosts the **web tier only**: the React console and the landing site, plus a small
serverless function that serves the browser runtime configuration. The API, Postgres, Redis and
the automation runtime stay where they are — on your own machines or your own cloud.

## What runs where

| Piece | Where | Why |
| --- | --- | --- |
| `apps/web` (React + Vite) | Vercel | Static bundle, served from the edge |
| `api/config.ts` | Vercel function | Serves `/config.json` so one build can serve any environment |
| `apps/api` (Fastify) | Your infrastructure | Needs Postgres, Redis and the provider credentials |
| Postgres, Redis, n8n | Your infrastructure | Stateful services do not belong on a serverless platform |

> The import bundle for both Vercel and n8n lives in [`deploy/`](../deploy/README.md): the
> Vercel config, the two n8n workflows and the environment variables in one place.
> The Vercel "services" (multi-service) notes are kept verbatim in
> [`VERCEL-SERVICES.txt`](./VERCEL-SERVICES.txt) for when the API tier moves to Vercel too.

## 1. Project settings

| Setting | Value |
| --- | --- |
| Root directory | repository root (leave empty) |
| Framework preset | Other |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm --filter @mediatic/web build` |
| Output directory | `apps/web/dist` |
| Node version | 22 (from `.nvmrc` / `engines`) |

These are the same values that `vercel.json` in the repository root declares, so the settings can
also be imported from the file.

## 2. Environment variables

Set these on the Vercel project (Production and Preview as needed):

| Variable | Example | Notes |
| --- | --- | --- |
| `PUBLIC_API_BASE_URL` | `https://api.example.com` | Public URL of your API. It must be reachable from the browser, so it needs HTTPS. |
| `PUBLIC_SUPABASE_URL` | `https://project.supabase.co` | Hosted Supabase, or your own auth gateway URL |
| `PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGci…` | The publishable anon key — never the service role key |
| `PUBLIC_THEME` | `system` | `light`, `dark` or `system` |
| `PUBLIC_DEMO_ACCOUNT_EMAIL` | — | Optional. Only set it on a demo deployment. |
| `PUBLIC_DEMO_ACCOUNT_PASSWORD` | — | Optional. Only set it on a demo deployment. |

`VITE_*` names are accepted as fallbacks because the build inlines them into the bundle. The
`PUBLIC_*` names are read at request time by `api/config.ts`, which is what you want when you
promote one build between environments.

## 3. Allow the console origin on the API

The browser calls the API directly, so the API must accept requests from the Vercel domain.
Add it to the API deployment's `ALLOWED_ORIGINS`:

```
ALLOWED_ORIGINS=https://your-project.vercel.app,https://your-project-git-main-your-org.vercel.app
```

Without this the console loads but every API call fails with a CORS error. The API refuses every
origin when `ALLOWED_ORIGINS` is empty.

## 4. Deploy

```bash
npx vercel link
npx vercel env add PUBLIC_API_BASE_URL production
npx vercel env add PUBLIC_SUPABASE_URL production
npx vercel env add PUBLIC_SUPABASE_ANON_KEY production
npx vercel --prod
```

Or connect the repository in the Vercel dashboard and let it build on every push to `main`.

## 5. Verify

```bash
node scripts/verify-vercel-build.mjs   # deployment contract (build command, rewrites, function)
curl -fsS https://your-project.vercel.app/config.json | jq .   # runtime configuration
curl -fsSI https://your-project.vercel.app/console/overview   # SPA fallback serves the app
```

Checklist for a live deployment:

- `/config.json` returns JSON with `apiBaseUrl`, `supabaseUrl` and `supabaseAnonKey`.
- `/` serves the landing page; `/console/signin` serves the console (SPA fallback).
- Signing in works and `/#/console/overview` loads with no console errors.
- `apiBaseUrl` is reachable from the browser's origin (no CORS error in the console).
- The API's `ALLOWED_ORIGINS` contains the production domain.

## 6. Publishing your own API

If you want the API behind the same domain, put it behind a reverse proxy (nginx, Cloudflare or
a Vercel rewrite to an absolute URL) and set `PUBLIC_API_BASE_URL` to that domain. Do not point
`/api/*` at a serverless function that talks to Postgres: the API is a long-running Fastify
service with a connection pool and background workers, and it belongs on a real server.

## Notes and limits

- Vercel's free plan caps the function invocations per day. `api/config.ts` is called once per
  page load, so a busy site will need a paid plan or a longer cache strategy.
- The automation runtime (n8n) and the provider token encryption keys live outside Vercel. Moving
  the console to Vercel does not move them.
- The anonymous deployment exposes no provider secrets: the browser only ever sees the anon key
  and the API base URL.
