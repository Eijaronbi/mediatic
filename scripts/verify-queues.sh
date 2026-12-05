#!/usr/bin/env bash
# verify-queues.sh
# mediatic — starts a real Redis and proves the BullMQ queue foundation works
# end to end: every declared queue accepts a job, a worker consumes it, and the
# tenant context survives the round trip.
#
#   ./scripts/verify-queues.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${MEDIATIC_VERIFY_REDIS:-mediatic-verify-redis}"
IMAGE="${MEDIATIC_VERIFY_REDIS_IMAGE:-redis:7-alpine}"
PORT="${MEDIATIC_VERIFY_REDIS_PORT:-6399}"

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
docker run -d --name "$CONTAINER" -p "${PORT}:6379" "$IMAGE" >/dev/null

echo "==> waiting for redis"
ready=0
for _ in $(seq 1 30); do
  if docker exec "$CONTAINER" redis-cli ping 2>/dev/null | grep -q PONG; then
    ready=1
    break
  fi
  sleep 1
done

if [ "$ready" -ne 1 ]; then
  echo "redis did not become ready" >&2
  docker logs "$CONTAINER" >&2 || true
  exit 1
fi

echo "==> running the queue round trip"
cd "$ROOT"
REDIS_URL="redis://127.0.0.1:${PORT}" pnpm exec tsx packages/workflows/testing/queue-live-check.ts

echo "PASS: queue foundation verified against a live Redis"
