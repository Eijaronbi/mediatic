import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import type { AppConfig } from "@mediatic/config";
import { createAdminClient, type SupabaseAdminClient } from "@mediatic/database";
import { registerAuth } from "./plugins/auth.js";
import { registerErrorHandler } from "./plugins/errorHandler.js";
import { registerAgentRoutes } from "./routes/agents.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerApprovalRoutes } from "./routes/approvals.js";
import { registerDeletionRequestRoutes } from "./routes/deletion-requests.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerIntegrationRoutes } from "./routes/integrations.js";
import { registerMediaRoutes } from "./routes/media.js";
import { registerPipelineRoutes } from "./routes/pipelines.js";
import { registerSiteRoutes } from "./routes/site.js";
import { registerTenantRoutes } from "./routes/tenants.js";
import { registerWorkflowRoutes } from "./routes/workflows.js";
import { createAgentRuntime } from "./runtime.js";

/**
 * Removes the authorization code and the state from a logged URL.
 *
 * The OAuth callback carries both in the query string, and a request log is
 * the last place a credential should end up.
 */
function redactUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/([?&](?:code|state)=)[^&]*/gi, "$1[redacted]");
}

export interface BuiltApp {
  app: FastifyInstance;
  db: SupabaseAdminClient;
}

export function buildApp(config: AppConfig): BuiltApp {
  const app = Fastify({
    logger: {
      level: config.logging.level,
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "*.apiKey",
        "*.accessToken",
        "*.access_token",
        "*.refresh_token",
        "*.client_secret",
        "*.api_key",
        "*.code",
        "*.state",
        "req.query.code",
        "req.query.state",
      ],
      serializers: {
        req(request: { method?: string; url?: string }): Record<string, unknown> {
          return {
            method: request.method,
            url: redactUrl(request.url),
          };
        },
      },
      ...(config.logging.pretty ? { transport: { target: "pino-pretty" } } : {}),
    },
    trustProxy: true,
    disableRequestLogging: config.isProduction,
  });

  const db = createAdminClient(config);
  const runtime = createAgentRuntime(config, db);

  app.addHook("onClose", async () => {
    await runtime.worker?.stop();
  });

  registerErrorHandler(app);
  registerAuth(app, config);

  void app.register(helmet, { contentSecurityPolicy: false });
  void app.register(multipart, {
    limits: { fileSize: 512 * 1024 * 1024, files: 1 },
  });
  void app.register(cors, {
    origin: config.http.allowedOrigins.length > 0 ? config.http.allowedOrigins : false,
    credentials: true,
  });
  void app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
  });

  if (runtime.worker && config.worker.inline) {
    void runtime.worker
      .start()
      .catch((error) => app.log.error({ error }, "agent worker stopped unexpectedly"));
  }

  registerHealthRoutes(app, config, db);
  registerAuthRoutes(app, config, db);
  registerTenantRoutes(app, config, db);
  registerIntegrationRoutes(app, config, db);
  registerAgentRoutes(app, config, db, runtime);
  registerApprovalRoutes(app, db, runtime, config);
  registerWorkflowRoutes(app, config);
  registerSiteRoutes(app, config, db);
  registerMediaRoutes(app, config, db);
  registerPipelineRoutes(app, config, db, runtime);
  registerDeletionRequestRoutes(app, config, db);

  return { app, db };
}
