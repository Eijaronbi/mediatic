import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { authenticate } from "../lib/auth.js";
import type { AppConfig } from "@mediatic/config";

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

/**
 * Attaches the authenticated user to the request.
 *
 * Authentication is verified against Supabase Auth on every protected route,
 * and the resulting client is user-scoped so database row level security is
 * always in force.
 */
export function registerAuth(app: FastifyInstance, config: AppConfig): void {
  app.decorate("authenticate", async (request: FastifyRequest, _reply: FastifyReply) => {
    const user = await authenticate(request, config);
    request.user = user;
  });
}
