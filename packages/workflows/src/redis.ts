import Redis from "ioredis";
import type { AppConfig } from "@mediatic/config";

export type RedisClient = Redis;

export function createRedisClient(config: AppConfig, options: { lazyConnect?: boolean } = {}): RedisClient {
  const client = new Redis(config.redis.url, {
    lazyConnect: options.lazyConnect ?? false,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });

  client.on("error", (error) => {
    console.error("redis error", { message: error.message });
  });

  return client;
}
