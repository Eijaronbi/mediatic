#!/usr/bin/env bash
# verify-infrastructure.sh
# mediatic — applies the database migrations to a real PostgreSQL server and
# proves tenant isolation with the row-level-security policies.
#
#   ./scripts/verify-infrastructure.sh
#
# Requires Docker. The container is created and removed by this script.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_DIR="$ROOT/packages/database"
CONTAINER="${MEDIATIC_VERIFY_CONTAINER:-mediatic-verify-pg}"
DB_NAME="${MEDIATIC_VERIFY_DB:-mediatic}"
IMAGE="${MEDIATIC_VERIFY_IMAGE:-postgres:16-alpine}"
PASSWORD="${MEDIATIC_VERIFY_PASSWORD:-postgres}"

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is required to run this verification" >&2
  exit 1
fi

echo "==> starting $IMAGE"
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD="$PASSWORD" \
  -e POSTGRES_DB="$DB_NAME" \
  "$IMAGE" >/dev/null

echo "==> waiting for postgres"
ready=0
for _ in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -U postgres -d "$DB_NAME" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done

if [ "$ready" -ne 1 ]; then
  echo "postgres did not become ready" >&2
  docker logs "$CONTAINER" >&2 || true
  exit 1
fi

psql_exec() {
  docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -q -U postgres -d "$DB_NAME"
}

echo "==> applying the local Supabase shim"
psql_exec < "$DB_DIR/testing/supabase_shim.sql"

echo "==> applying migrations"
for file in "$DB_DIR"/migrations/*.sql; do
  echo "    $(basename "$file")"
  psql_exec < "$file"
done

echo "==> applying local grants"
psql_exec < "$DB_DIR/testing/local_grants.sql"

echo "==> asserting tenant isolation"
psql_exec < "$DB_DIR/testing/rls_isolation.sql"

echo "==> checking the resulting schema"
tables=$(docker exec "$CONTAINER" psql -U postgres -d "$DB_NAME" -tAc \
  "select count(*) from information_schema.tables where table_schema = 'public'")
policies=$(docker exec "$CONTAINER" psql -U postgres -d "$DB_NAME" -tAc \
  "select count(*) from pg_policies where schemaname = 'public'")
indexes=$(docker exec "$CONTAINER" psql -U postgres -d "$DB_NAME" -tAc \
  "select count(*) from pg_indexes where schemaname = 'public'")

echo "    tables:   $tables"
echo "    policies: $policies"
echo "    indexes:  $indexes"

if [ "$tables" -lt 18 ]; then
  echo "expected at least 18 public tables, found $tables" >&2
  exit 1
fi

if [ "$policies" -lt 30 ]; then
  echo "expected at least 30 row-level-security policies, found $policies" >&2
  exit 1
fi

echo "PASS: migrations applied and tenant isolation verified"
