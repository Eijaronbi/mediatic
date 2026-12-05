// queue-live-check.ts
// mediatic — live verification of the Redis and BullMQ foundation.
//
// Enqueues a job on every declared queue, consumes it with a real worker, and
// asserts that the job ran and that the tenant context survived the round
// trip. Run against a live Redis:
//
//   REDIS_URL=redis://127.0.0.1:6379 pnpm tsx packages/workflows/testing/queue-live-check.ts

import { createRedisClient } from "../src/redis.js";
import { createQueues, createWorker, QUEUE_NAMES } from "../src/queues.js";
import type { JobContext, JobPayload } from "../src/queues.js";
import type { Worker } from "bullmq";

const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const jobTimeoutMs = 15_000;

const client = createRedisClient({
  redis: { url: redisUrl },
} as never);

const context: JobContext = {
  tenantId: "11111111-1111-1111-1111-111111111111",
  workspaceId: "bbbbbbbb-0000-4000-8000-000000000001",
  runId: "cccccccc-0000-4000-8000-000000000001",
};

const queues = createQueues(client);
const names = Object.values(QUEUE_NAMES);

let failures = 0;

function check(label: string, condition: boolean): void {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}`);
  }
}

console.log(`checking ${names.length} queues against ${redisUrl}`);

for (const name of names) {
  const queue = queues.get(name);
  if (!queue) {
    failures += 1;
    console.error(`  FAIL ${name}: queue was not created`);
    continue;
  }

  let worker: Worker<JobPayload> | undefined;
  let timer: NodeJS.Timeout | undefined;

  const received = await new Promise<JobPayload | null>((resolve) => {
    timer = setTimeout(() => resolve(null), jobTimeoutMs);

    worker = createWorker(name, client, async (job) => {
      resolve(job.data);
      return { ok: true };
    });

    void queue.enqueue(
      { marker: `probe-${name}` },
      { context, jobId: `live-check-${name}-${Date.now()}` },
    );
  });

  if (timer) clearTimeout(timer);

  check(`${name}: job was consumed`, received !== null);
  check(
    `${name}: tenant context survived the round trip`,
    received?.context.tenantId === context.tenantId,
  );
  check(
    `${name}: payload survived the round trip`,
    received?.data.marker === `probe-${name}`,
  );

  const counts = await queue.counts();
  check(`${name}: queue reports counters`, typeof counts.waiting === "number");

  await worker?.close();
}

for (const queue of queues.values()) {
  await queue.close();
}
await client.quit();

if (failures > 0) {
  console.error(`FAILED: ${failures} assertion(s) did not hold`);
  process.exit(1);
}

console.log(`PASS: all ${names.length} queues enqueued and consumed a job`);
process.exit(0);
