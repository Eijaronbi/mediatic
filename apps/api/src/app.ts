import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { AppConfig } from "@mediatic/config";
import { createAdminClient, type SupabaseAdminClient } from "@mediatic/database";
import { registerAuth } from "./plugins/auth.js";
import { registerErrorHandler } from "./plugins/errorHandler.js";
import { registerAgentRoutes } from "./routes/agents.js";
import { registerApprovalRoutes } from "./routes/approvals.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerIntegrationRoutes } from "./routes/integrations.js";
import { registerTenantRoutes } from "./routes/tenants.js";
import { registerWorkflowRoutes } from "./routes/workflows.js";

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

  app.addHook("onClose", async () => {
    // Supabase clients hold a fetch pool; nothing to release beyond GC.
  });

  registerErrorHandler(app);
  registerAuth(app, config);

  void app.register(helmet, { contentSecurityPolicy: false });
  void app.register(cors, {
    origin: config.http.allowedOrigins.length > 0 ? config.http.allowedOrigins : false,
    credentials: true,
  });
  void app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
  });

  registerHealthRoutes(app, config, db);
  registerTenantRoutes(app, db);
  registerIntegrationRoutes(app, config, db);
  registerAgentRoutes(app, config, db);
  registerApprovalRoutes(app, db);
  registerWorkflowRoutes(app, config);

  return { app, db };
}
