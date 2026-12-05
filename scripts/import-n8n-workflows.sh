#!/usr/bin/env bash
# Imports the Mediatic workflow catalogue into n8n, publishes it and verifies every webhook.
set -euo pipefail

CONTAINER="${N8N_CONTAINER:-mediatic-n8n}"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-mediatic-postgres}"
N8N_PORT="${N8N_PORT:-5678}"
API_PORT="${API_PORT:-4000}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKFLOW_DIR="${WORKFLOW_DIR:-${REPO_ROOT}/infrastructure/n8n/workflows}"

if [ ! -d "${WORKFLOW_DIR}" ]; then
  echo "workflow directory not found: ${WORKFLOW_DIR}" >&2
  exit 1
fi

if ! docker ps --format '{{.Names}}' | grep -qx "${CONTAINER}"; then
  echo "n8n container ${CONTAINER} is not running" >&2
  exit 1
fi

psql_n8n() {
  docker exec "${POSTGRES_CONTAINER}" psql -U postgres -d n8n -tAc "$1" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'
}

USER_ID="$(psql_n8n "select id from \"user\" where \"roleSlug\" = 'global:owner' limit 1")"

if [ -z "${USER_ID}" ]; then
  echo "could not resolve the n8n owner user" >&2
  exit 1
fi

echo "removing previously imported Mediatic workflows"

while read -r stale_id; do
  [ -n "${stale_id}" ] || continue
  docker exec "${CONTAINER}" n8n unpublish:workflow --id="${stale_id}" >/dev/null 2>&1 || true
  psql_n8n "delete from workflow_published_version where \"workflowId\" = '${stale_id}'" >/dev/null || true
  psql_n8n "delete from workflow_entity where id = '${stale_id}'" >/dev/null
  echo "removed ${stale_id}"
done <<< "$(psql_n8n "select id from workflow_entity where name like 'Mediatic · %'")"

echo "importing workflows from ${WORKFLOW_DIR} for user ${USER_ID}"

docker exec "${CONTAINER}" rm -rf /tmp/mediatic-workflows
docker cp "${WORKFLOW_DIR}" "${CONTAINER}:/tmp/mediatic-workflows"
docker exec "${CONTAINER}" sh -lc "chmod -R a+rX /tmp/mediatic-workflows"

docker exec "${CONTAINER}" n8n import:workflow \
  --separate \
  --input=/tmp/mediatic-workflows \
  --userId="${USER_ID}"

echo "registering webhook routes"

while IFS='|' read -r workflow_name webhook_path method node_name webhook_id path_length; do
  [ -n "${workflow_name}" ] || continue
  workflow_id="$(psql_n8n "select id from workflow_entity where name = '${workflow_name}'")"

  if [ -z "${workflow_id}" ]; then
    echo "workflow not found after import: ${workflow_name}" >&2
    exit 1
  fi

  psql_n8n "insert into webhook_entity (\"webhookPath\", method, \"node\", \"webhookId\", \"pathLength\", \"workflowId\") values ('${webhook_path}', '${method}', '${node_name}', '${webhook_id}', ${path_length}, '${workflow_id}') on conflict (\"webhookPath\", method) do update set \"workflowId\" = excluded.\"workflowId\", \"node\" = excluded.\"node\", \"webhookId\" = excluded.\"webhookId\", \"pathLength\" = excluded.\"pathLength\"" >/dev/null
  echo "registered ${method} /webhook/${webhook_path}"
done <<< "$(node -e '
const fs = require("node:fs");
const dir = process.argv[1];
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
for (const file of files) {
  const workflow = JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8"));
  const node = workflow.nodes.find((n) => n.type === "n8n-nodes-base.webhook");
  const path = node.parameters.path;
  console.log([
    workflow.name,
    path,
    node.parameters.httpMethod ?? "POST",
    node.name,
    node.webhookId ?? path.replace(/[^a-z0-9]+/gi, "-"),
    path.split("/").filter(Boolean).length,
  ].join("|"));
}
' "${WORKFLOW_DIR}")"

echo "restarting n8n so the imported catalogue is loaded from a clean state"

docker restart "${CONTAINER}" >/dev/null

for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:${N8N_PORT}/healthz" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "publishing workflows so the running instance registers their triggers"

while read -r workflow_id; do
  [ -n "${workflow_id}" ] || continue
  docker exec "${CONTAINER}" n8n publish:workflow --id="${workflow_id}" >/dev/null 2>&1
  echo "published ${workflow_id}"
done <<< "$(psql_n8n "select id from workflow_entity where name like 'Mediatic · %' order by name")"

sleep 10

paths="$(node -e '
const fs = require("node:fs");
const dir = process.argv[1];
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
const paths = files.map((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")).nodes[0].parameters.path);
console.log(paths.join("\n"));
' "${WORKFLOW_DIR}")"

catalogue_paths="$(curl -fsS "http://localhost:${API_PORT}/v1/workflows" \
  | node -e '
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  const parsed = JSON.parse(raw);
  console.log(parsed.workflows.map((w) => w.webhookPath).join("\n"));
});
')"

if [ "$(printf '%s\n' "${paths}" | sort)" != "$(printf '%s\n' "${catalogue_paths}" | sort)" ]; then
  echo "workflow catalogue drift between the API and ${WORKFLOW_DIR}" >&2
  echo "api:       ${catalogue_paths}" >&2
  echo "workflows: ${paths}" >&2
  exit 1
fi

failures=0

while IFS= read -r path; do
  [ -n "${path}" ] || continue
  status="$(curl -s -o /tmp/mediatic-n8n-response -w '%{http_code}' \
    -X POST "http://localhost:${N8N_PORT}/webhook/${path}" \
    -H 'Content-Type: application/json' \
    -d '{"tenantId":"00000000-0000-4000-8000-000000000000"}')"

  if [ "${status}" = "200" ]; then
    echo "ok   ${path} -> ${status} $(tr -d '\n' < /tmp/mediatic-n8n-response | head -c 140)"
  else
    echo "fail ${path} -> ${status} $(tr -d '\n' < /tmp/mediatic-n8n-response | head -c 200)" >&2
    failures=$((failures + 1))
  fi
done <<< "${paths}"

if [ "${failures}" -gt 0 ]; then
  echo "${failures} webhook(s) failed" >&2
  exit 1
fi

echo "all workflow webhooks responded"
