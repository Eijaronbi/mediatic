# Test plan
git checkout main && git pull && git checkout -b production-readiness && git am patches/0001-*.patch patches/0002-*.patch
npx -y pnpm@10.34.3 install
npx -y pnpm@10.34.3 typecheck
npx -y pnpm@10.34.3 lint
npx -y pnpm@10.34.3 test
npx -y pnpm@10.34.3 --filter @mediatic/web build
grep -rn "demoAccount" apps/web/dist/config.json (expect null)

## Live checks (operator only)
1. Signed-out visit to /#/console opens the Clerk form with no intermediate panel. Check that Google is not offered; enable Facebook in the Clerk dashboard.
2. The Pages workflow publishes "demoAccount": null.
3. docker compose -f docker-compose.yml -f docker-compose.prod.yml config shows no DEV_USER_* or SEED_DEV_DATA. The API refuses to boot in production if they are set.
4. Meta connect and disconnect, Brevo send, n8n webhooks and the live API at api.mediatic.justusnwosu.xyz. These are not deployed or tested.
