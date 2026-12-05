#!/usr/bin/env bash
# verify-web-connections.sh
# mediatic — proves the browser contract end to end.
#
# The web container serves the single page application and proxies /api to the
# API and /auth to the local Supabase gateway. This script drives exactly the
# paths the browser uses: the public registry, a real sign-in, the tenant
# scoped reads, an approval decision and an agent run.
#
#   ./scripts/verify-web-connections.sh
#
# Requires the local stack to be running (docker compose up).

set -euo pipefail

WEB_URL="${MEDIATIC_WEB_URL:-http://localhost:5173}"
AUTH_URL="${MEDIATIC_AUTH_URL:-http://localhost:9999}"
DEV_USER_EMAIL="${DEV_USER_EMAIL:-operator@mediatic.local}"
DEV_USER_PASSWORD="${DEV_USER_PASSWORD:-mediatic-dev-password}"

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

expect_status() {
  local expected="$1"
  local actual="$2"
  local label="$3"
  if [ "$actual" != "$expected" ]; then
    fail "$label returned $actual, expected $expected"
  fi
  echo "    ok  $label ($actual)"
}

echo "==> web document"
web_status=$(curl -s -o /tmp/mediatic-web.html -w '%{http_code}' "$WEB_URL/")
expect_status 200 "$web_status" "GET /"
grep -q "<div id=\"root\">" /tmp/mediatic-web.html || fail "the served document is not the application shell"
grep -q "mediatic" /tmp/mediatic-web.html || fail "the served document does not mention mediatic"
echo "    ok  application shell served"

echo "==> runtime configuration"
config_status=$(curl -s -o /tmp/mediatic-config.json -w '%{http_code}' "$WEB_URL/config.json")
expect_status 200 "$config_status" "GET /config.json"
grep -q '"apiBaseUrl"' /tmp/mediatic-config.json || fail "config.json does not publish a runtime configuration"
node -e "JSON.parse(require('fs').readFileSync('/tmp/mediatic-config.json','utf8'))" \
  || fail "config.json is not valid JSON, so the browser falls back to its defaults"
echo "    ok  runtime configuration published and valid"

echo "==> public registry through the web proxy"
health=$(curl -s -w '\n%{http_code}' "$WEB_URL/api/health")
expect_status 200 "$(printf '%s' "$health" | tail -n1)" "GET /api/health"
printf '%s' "$health" | head -n -1 | grep -q '"service":"mediatic-api"' || fail "the API did not identify itself"
echo "    ok  API identified itself"

agents_status=$(curl -s -o /tmp/mediatic-agents.json -w '%{http_code}' "$WEB_URL/api/v1/agents")
expect_status 200 "$agents_status" "GET /api/v1/agents"
grep -q '"agents"' /tmp/mediatic-agents.json || fail "the agent registry is empty"
echo "    ok  agent registry returned"

providers_status=$(curl -s -o /tmp/mediatic-providers.json -w '%{http_code}' "$WEB_URL/api/v1/integrations/catalog")
expect_status 200 "$providers_status" "GET /api/v1/integrations/catalog"
grep -q '"providers"' /tmp/mediatic-providers.json || fail "the provider registry is empty"
echo "    ok  provider registry returned"

workflows_status=$(curl -s -o /tmp/mediatic-workflows.json -w '%{http_code}' "$WEB_URL/api/v1/workflows")
expect_status 200 "$workflows_status" "GET /api/v1/workflows"
echo "    ok  workflow registry returned"

echo "==> sign in"
token_response=$(curl -s -X POST "$AUTH_URL/auth/v1/token?grant_type=password" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$DEV_USER_EMAIL\",\"password\":\"$DEV_USER_PASSWORD\"}")
token=$(printf '%s' "$token_response" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
[ -n "$token" ] || fail "the local auth gateway did not return an access token"
echo "    ok  access token issued"

me_status=$(curl -s -o /tmp/mediatic-me.json -w '%{http_code}' "$WEB_URL/api/v1/me" -H "Authorization: Bearer $token")
expect_status 200 "$me_status" "GET /api/v1/me"
tenant_id=$(sed -n 's/.*"tenants":\[{"id":"\([^"]*\)".*/\1/p' /tmp/mediatic-me.json)
[ -n "$tenant_id" ] || fail "the account has no tenant"
echo "    ok  account resolved to tenant $tenant_id"

unauthorized=$(curl -s -o /dev/null -w '%{http_code}' "$WEB_URL/api/v1/me")
expect_status 401 "$unauthorized" "GET /api/v1/me without a token"

echo "==> tenant scoped reads"
for path in integrations approvals tools workspaces; do
  status=$(curl -s -o "/tmp/mediatic-$path.json" -w '%{http_code}' "$WEB_URL/api/v1/tenants/$tenant_id/$path" \
    -H "Authorization: Bearer $token")
  expect_status 200 "$status" "GET /api/v1/tenants/:tenantId/$path"
done

approvals=$(cat /tmp/mediatic-approvals.json)
pending_id=$(printf '%s' "$approvals" | sed -n 's/.*"id":"\([^"]*\)","kind":"[^"]*","subject_type[^}]*"status":"pending".*/\1/p' | head -n1) || true
if [ -z "$pending_id" ]; then
  pending_id=$(printf '%s' "$approvals" | tr '{' '\n' | grep '"status":"pending"' | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -n1) || true
fi

if [ -n "$pending_id" ]; then
  decision=$(curl -s -o /tmp/mediatic-decision.json -w '%{http_code}' \
    -X POST "$WEB_URL/api/v1/tenants/$tenant_id/approvals/$pending_id/decision" \
    -H "Authorization: Bearer $token" \
    -H "Content-Type: application/json" \
    -d '{"decision":"approved","reason":"Verified by the connection check"}')
  expect_status 200 "$decision" "POST approval decision"
  grep -q '"status":"approved"' /tmp/mediatic-decision.json || fail "the decision was not recorded as approved"
  echo "    ok  approval recorded"
else
  echo "    --  no pending approval to decide"
fi

echo "==> agent run"
run=$(curl -s -o /tmp/mediatic-run.json -w '%{http_code}' \
  -X POST "$WEB_URL/api/v1/tenants/$tenant_id/agents/strategist/runs" \
  -H "Authorization: Bearer $token" \
  -H "Content-Type: application/json" \
  -d '{"input":{"brief":"Spring collection across paid social"},"async":true}')
expect_status 202 "$run" "POST agent run"
grep -q '"status":"queued"' /tmp/mediatic-run.json || fail "the run was not queued"
echo "    ok  run queued"

echo "PASS: the browser contract works against the running stack"
