# Mediatic production-readiness review (base 53c8cd8)

## Drafted (2 patches, not compiled or run here: no shell)
- 0001: console route opens Clerk directly and shows only "Opening sign in…". The "Sign in to your workspace" panel is removed from the Clerk path. Pure gate function plus vitest test.
- 0002: demo purge. pages.yml, entrypoint-web.sh and api/config.ts always publish "demoAccount": null. SignIn.tsx demo auto sign-in and the config field are removed. The seed step is gated on SEED_DEV_DATA=true and APP_ENV!=production. New docker-compose.prod.yml overlay. loadConfig refuses to start in production when DEV_USER_* or SEED_DEV_DATA is set (tests added).

## Not done (budget ran out)
- Item 3: Facebook connect journey, Ads pipeline board, prompt presets. Findings: Agents.tsx already has the editor and the PUT/reset routes. Presets can be a pure data file plus "Use this" calling PUT /v1/tenants/:id/agents/:key/prompt (40 to 8000 characters). GET /v1/tenants/:id/pipelines already returns automation_runs. PipelineState statuses are waiting_for_owner, finished and failed. Console.tsx SECTIONS and Section() are the place to add a board.
- Item 4: customer n8n HTTP Request workflow.
- Item 5: media worker with Remotion, Chromium and MEDIA_RENDER_*.

## Risks
- SEED_DEV_DATA now defaults to false in compose. Local dev needs SEED_DEV_DATA=true in .env.
- If the Clerk modal is dismissed, the page stays on "Opening sign in…". Only a failure shows a Try again button.
- The password form still carries the "Clerk" side copy. It only shows when Clerk is not configured.
- The live API is not deployed.

## Verdict: NO-GO
Conditions: apply and verify patches 1 and 2; build items 3 to 5; deploy the API with APP_ENV=production on the prod overlay; pass the Meta, Brevo and n8n live checks.
