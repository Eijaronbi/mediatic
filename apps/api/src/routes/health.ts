import type { FastifyInstance } from "fastify";
import { metricsRegistry } from "../lib/metrics.js";
import type { AppConfig } from "@mediatic/config";
import { createPostgresPool, type SupabaseAdminClient } from "@mediatic/database";
import { N8nClient } from "@mediatic/workflows";

const READY_TIMEOUT_MS = 2_500;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function registerHealthRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  const n8n = new N8nClient(config);
  const directDatabase = config.supabase.dbUrl ? createPostgresPool(config.supabase.dbUrl) : undefined;

  app.get("/health", async () => ({
    status: "ok",
    service: "mediatic-api",
    environment: config.env,
    uptimeSeconds: Math.round(process.uptime()),
  }));

  app.get("/ready", async (_request, reply) => {
    const checks: Record<string, { ok: boolean; detail?: string }> = {};

    try {
      if (directDatabase) {
        // A direct PostgreSQL connection is configured, so probe it directly.
        await withTimeout(directDatabase.ping(), READY_TIMEOUT_MS, "database probe timed out");
        checks.database = { ok: true };
      } else {
        const { error } = await withTimeout(
          Promise.resolve(db.from("tenants").select("id").limit(1)),
          READY_TIMEOUT_MS,
          "database probe timed out",
        );
        checks.database = error ? { ok: false, detail: error.message } : { ok: true };
      }
    } catch (error) {
      checks.database = { ok: false, detail: error instanceof Error ? error.message : "unknown error" };
    }

    try {
      checks.n8n = { ok: await withTimeout(n8n.health(), READY_TIMEOUT_MS, "n8n probe timed out") };
    } catch (error) {
      checks.n8n = { ok: false, detail: error instanceof Error ? error.message : "unknown error" };
    }

    const ready = Object.values(checks).every((check) => check.ok);
    reply.status(ready ? 200 : 503).send({ ready, checks });
  });

  app.get("/metrics", async (request, reply) => {
    if (config.metrics.authToken) {
      const provided = request.headers.authorization?.replace(/^Bearer\s+/i, "");
      if (provided !== config.metrics.authToken) {
        reply.status(401).send({ error: { code: "UNAUTHENTICATED", message: "Metrics token required" } });
        return;
      }
    }

    reply.header("Content-Type", metricsRegistry.contentType);
    reply.send(await metricsRegistry.metrics());
  });
}
