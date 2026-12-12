import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AppError } from "@mediatic/shared";
import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import {
  ClerkAuthError,
  ClerkUnavailableError,
  fetchClerkUser,
  isClerkConfigured,
  resolveMediaticAccount,
  signSessionToken,
  verifyClerkToken,
} from "../lib/clerk.js";

const sessionSchema = z.object({
  token: z.string().min(1).optional(),
});

/**
 * Exchanges a Clerk session token for a Mediatic session.
 *
 * The browser proves who it is with Clerk, and the API answers with the token
 * it expects on every other call. The token is signed with the database
 * signing secret, so the caller's row level security policies still apply to
 * every query the session makes.
 */
export function registerAuthRoutes(app: FastifyInstance, config: AppConfig, db: SupabaseAdminClient): void {
  app.get("/v1/auth/methods", async () => ({
    clerk: isClerkConfigured(config),
  }));

  app.post("/v1/auth/session", async (request) => {
    if (!isClerkConfigured(config)) {
      throw new AppError(
        "CONFIGURATION_ERROR",
        "Sign-in is not set up on this deployment yet. Ask the workspace owner to finish it.",
        { statusCode: 503 },
      );
    }

    const body = sessionSchema.safeParse(request.body ?? {});
    const header = request.headers.authorization ?? "";
    const token = body.success && body.data.token
      ? body.data.token
      : header.toLowerCase().startsWith("bearer ")
        ? header.slice(7).trim()
        : "";

    if (!token) {
      throw new ClerkAuthError("Sign in first, then try again.");
    }

    const identity = await verifyClerkToken(token, config);
    const clerkUser = await fetchClerkUser(identity.clerkUserId, config);
    const account = await resolveMediaticAccount(db, config, identity, clerkUser);

    const email = clerkUser?.email || identity.email || "";
    const accessToken = signSessionToken(account.userId, email, config);

    return {
      accessToken,
      expiresIn: 3600,
      user: {
        id: account.userId,
        email,
        name: clerkUser?.name ?? identity.name,
      },
      tenantId: account.tenantId,
      tenants: account.tenants,
    };
  });
}

export { ClerkUnavailableError };
