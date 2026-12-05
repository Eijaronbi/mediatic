import { Queue, Worker, type Job } from "bullmq";
import type { AppConfig } from "@mediatic/config";
import { createRedisClient, type RedisClient } from "./redis.js";

export const QUEUE_NAMES = {
  agentRuns: "agent-runs",
  publishing: "publishing",
  analytics: "analytics",
  mediaGeneration: "media-generation",
  approvals: "approvals",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export interface JobContext {
  tenantId: string;
  workspaceId?: string;
  runId?: string;
}

export interface JobPayload<T = Record<string, unknown>> {
  context: JobContext;
  data: T;
}

export interface JobHandler<T = Record<string, unknown>> {
  (job: Job<JobPayload<T>>): Promise<unknown>;
}

/**
 * BullMQ queue wrapper.
 *
 * Every job carries the tenant in its payload so workers can enforce tenant
 * scope without relying on ambient state.
 */
export class JobQueue {
  readonly name: QueueName;
  private readonly queue: Queue<JobPayload>;

  constructor(name: QueueName, connection: RedisClient) {
    this.name = name;
    this.queue = new Queue<JobPayload>(name, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "exponential", delay: 2_000 },
        removeOnComplete: { age: 86_400, count: 1_000 },
        removeOnFail: { age: 604_800, count: 5_000 },
      },
    });
  }

  async enqueue(
    data: Record<string, unknown>,
    options: { context: JobContext; delay?: number; jobId?: string } ,
  ): Promise<string> {
    const job = await this.queue.add("task", { context: options.context, data }, {
      ...(options.delay !== undefined ? { delay: options.delay } : {}),
      ...(options.jobId !== undefined ? { jobId: options.jobId } : {}),
    });
    return job.id ?? "";
  }

  async counts(): Promise<Record<string, number>> {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
      this.queue.getDelayedCount(),
    ]);
    return { waiting, active, completed, failed, delayed };
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}

export function createWorker<T = Record<string, unknown>>(
  name: QueueName,
  connection: RedisClient,
  handler: JobHandler<T>,
): Worker<JobPayload<T>> {
  return new Worker<JobPayload<T>>(name, handler, {
    connection,
    concurrency: 5,
    limiter: { max: 20, duration: 1_000 },
  });
}

export function createQueues(
  connection: RedisClient,
  names: QueueName[] = Object.values(QUEUE_NAMES),
): Map<QueueName, JobQueue> {
  const queues = new Map<QueueName, JobQueue>();
  for (const name of names) {
    queues.set(name, new JobQueue(name, connection));
  }
  return queues;
}

export function redisFromConfig(config: AppConfig): RedisClient {
  return createRedisClient(config);
}
