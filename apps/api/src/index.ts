import "dotenv/config";
import { loadConfig } from "@mediatic/config";
import { buildApp } from "./app.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const { app } = buildApp(config);

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down");
    await app.close();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  try {
    await app.listen({ host: config.http.host, port: config.http.port });
    app.log.info(
      { env: config.env, port: config.http.port },
      "mediatic api started",
    );
  } catch (error) {
    app.log.error(error, "failed to start mediatic api");
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("unhandled startup error", error);
  process.exit(1);
});
