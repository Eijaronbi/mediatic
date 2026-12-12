import "dotenv/config";
import { loadConfig } from "@mediatic/config";
import { createAdminClient } from "@mediatic/database";
import { AgentWorker } from "@mediatic/agents";
import { logger } from "./lib/logger.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const db = createAdminClient(config);

  if (!config.worker.enabled) {
    logger.error("the agent worker is disabled (WORKER_ENABLED is false)");
    process.exit(1);
  }

  const worker = new AgentWorker({ config, db });

  const shutdown = (signal: string): void => {
    logger.info(`worker received ${signal}, stopping`);
    void worker.stop().then(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  logger.info("worker started", {
    pollIntervalMs: config.worker.pollIntervalMs,
    batchSize: config.worker.batchSize,
  });

  await worker.start();
}

main().catch((error) => {
  logger.error("unhandled worker error", { error: String(error) });
  process.exit(1);
});
