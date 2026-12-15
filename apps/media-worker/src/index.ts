import "dotenv/config";
import { loadConfig } from "@mediatic/config";
import { buildMediaWorker } from "./server.js";

const config = loadConfig();
const app = buildMediaWorker(config);

const port = Number(process.env.MEDIA_WORKER_PORT ?? 4100);
const host = process.env.MEDIA_WORKER_HOST ?? "0.0.0.0";

app.listen({ port, host }).catch((cause: unknown) => {
  process.stderr.write(
    `media worker could not start: ${cause instanceof Error ? cause.message : String(cause)}\n`,
  );
  process.exit(1);
});
