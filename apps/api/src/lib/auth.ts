import type { FastifyRequest } from "fastify";
import { timingSafeEqual as timingSafeEqualBuffers } from "node:crypto";
import { createUserClient, type SupabaseUserClient } from "@mediatic/database";
import { AppError, UnauthenticatedError } from "@mediatic/shared";
import type { AppConfig } from "@mediatic/config";

export interface AuthenticatedUser {
  id: string;
  email: string;
  client: SupabaseUserClient;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}

/**
 * Verifies the Supabase access token on the request.
 *
 * The token is validated against Supabase Auth, and the resulting client is
 * scoped to that user so Postgres row level security applies to every query
 * issued by the request.
 */
export async function authenticate(
  request: FastifyRequest,
  config: AppConfig,
): Promise<AuthenticatedUser> {
  const header = request.headers.authorization;
  if (!header || !header.toLowerCase().startsWith("bearer ")) {
    throw new UnauthenticatedError("Missing bearer token");
  }

  const token = header.slice(7).trim();
  if (!token) throw new UnauthenticatedError("Missing bearer token");

  const client = createUserClient(config, token);
  const { data, error } = await client.auth.getUser(token);

  if (error || !data.user) {
    throw new UnauthenticatedError("Invalid or expired access token");
  }

  return {
    id: data.user.id,
    email: data.user.email ?? "",
    client,
  };
}

/**
 * Verifies the token when one is present and leaves the request anonymous when
 * it is not.
 *
 * A public endpoint that shows more to a signed-in caller uses this: the
 * catalogue is readable without a token, but it tells an operator which
 * environment variables a deployment is still missing only when the caller is
 * authenticated.
 */
export async function authenticateIfPresent(
  request: FastifyRequest,
  config: AppConfig,
): Promise<AuthenticatedUser | null> {
  const header = request.headers.authorization;
  if (!header || !header.toLowerCase().startsWith("bearer ")) return null;

  try {
    return await authenticate(request, config);
  } catch {
    return null;
  }
}

export function requireUser(request: FastifyRequest): AuthenticatedUser {
  if (!request.user) {
    throw new AppError("UNAUTHENTICATED", "Authentication required");
  }
  return request.user;
}

/**
 * Checks the shared secret a trusted service, such as the media worker, uses.
 *
 * The secret is compared in constant time and only accepted when the
 * deployment configured one, so an unconfigured deployment never accepts a
 * request on this path.
 */
export function requireServiceToken(request: FastifyRequest, config: AppConfig): void {
  const expected = config.media.serviceToken;
  if (!expected) {
    throw new AppError("FORBIDDEN", "Service access is not configured");
  }

  const header = request.headers.authorization;
  const provided = header?.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";

  if (!provided || !timingSafeEqual(provided, expected)) {
    throw new AppError("FORBIDDEN", "Service access is not permitted");
  }
}

function timingSafeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqualBuffers(leftBuffer, rightBuffer);
}
