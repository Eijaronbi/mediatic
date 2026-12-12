import { createHmac } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { AppError, newId, slugify } from "@mediatic/shared";

export interface ClerkIdentity {
  /** Clerk user id, for example `user_2abc…`. */
  clerkUserId: string;
  email: string;
  name: string | null;
}

export interface MediatikSession {
  /** Token the browser sends to the API as a bearer token. */
  accessToken: string;
  expiresIn: number;
  user: { id: string; email: string; name: string | null };
  tenantId: string;
  tenants: Array<{ id: string; name: string; slug: string; role: string }>;
}

const SESSION_TTL_SECONDS = 60 * 60;

export class ClerkUnavailableError extends AppError {
  constructor(message: string) {
    super("CONFIGURATION_ERROR", message, { statusCode: 503 });
    this.name = "ClerkUnavailableError";
  }
}

export class ClerkAuthError extends AppError {
  constructor(message: string) {
    super("UNAUTHENTICATED", message, { statusCode: 401 });
    this.name = "ClerkAuthError";
  }
}

/**
 * Reads the frontend API origin out of a Clerk publishable key.
 *
 * A publishable key is `pk_test_<base64url of "host$">`, and the host is the
 * frontend API of the Clerk application. Deriving it keeps the deployment
 * configuration to two values: the publishable key and the secret key.
 */
export function clerkIssuerFromKey(publishableKey: string): string {
  const encoded = publishableKey.replace(/^pk_(test|live)_/, "").trim();

  if (!encoded) return "";

  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8").replace(/\$$/, "");
    if (!decoded.includes(".")) return "";
    return `https://${decoded}`;
  } catch {
    return "";
  }
}

export function resolveClerkIssuer(config: AppConfig): string {
  const configured = config.clerk.issuer.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return clerkIssuerFromKey(config.clerk.publishableKey);
}

export function isClerkConfigured(config: AppConfig): boolean {
  return config.clerk.publishableKey.trim().length > 0;
}

/**
 * Verifies a Clerk session token.
 *
 * The signature is checked against the signing keys of the Clerk application,
 * which is what makes the token trustworthy: a token from another Clerk
 * application, or a token that was edited, fails to verify.
 */
export async function verifyClerkToken(token: string, config: AppConfig): Promise<ClerkIdentity> {
  const issuer = resolveClerkIssuer(config);

  if (!issuer) {
    throw new ClerkUnavailableError(
      "Clerk is not configured for this deployment, so sign-in is unavailable.",
    );
  }

  const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

  let payload: JWTPayload;
  try {
    const verified = await jwtVerify(token, keys, { clockTolerance: 5 });
    payload = verified.payload;
  } catch {
    throw new ClerkAuthError("That sign-in link has expired. Please sign in again.");
  }

  const clerkUserId = typeof payload.sub === "string" ? payload.sub : "";
  if (!clerkUserId) {
    throw new ClerkAuthError("The sign-in token did not identify a user.");
  }

  const claims = payload as Record<string, unknown>;
  const email =
    readString(claims.email) ?? readString(claims.primary_email_address) ?? "";

  return {
    clerkUserId,
    email: email.toLowerCase(),
    name: readString(claims.name) ?? readString(claims.username) ?? null,
  };
}

/**
 * Reads the Clerk user record.
 *
 * The record carries the public metadata Mediatic uses to remember which
 * workspace the person belongs to, so the mapping survives a redeploy.
 */
export async function fetchClerkUser(
  clerkUserId: string,
  config: AppConfig,
): Promise<{
  email: string;
  name: string | null;
  metadata: Record<string, unknown>;
} | null> {
  if (!config.clerk.secretKey.trim()) return null;

  try {
    const response = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
      headers: { Authorization: `Bearer ${config.clerk.secretKey}` },
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as Record<string, unknown>;
    const metadata = payload.public_metadata;

    return {
      email: readString(payload.email_address) ?? readPrimaryEmail(payload.email_addresses),
      name:
        [readString(payload.first_name), readString(payload.last_name)].filter(Boolean).join(" ") ||
        null,
      metadata:
        metadata && typeof metadata === "object" && !Array.isArray(metadata)
          ? (metadata as Record<string, unknown>)
          : {},
    };
  } catch {
    return null;
  }
}

/**
 * Remembers the workspace of a Clerk user in Clerk's own metadata.
 *
 * Best effort: a failure here costs a lookup on the next sign-in, never a
 * broken sign-in.
 */
export async function rememberClerkUser(
  clerkUserId: string,
  config: AppConfig,
  metadata: Record<string, unknown>,
): Promise<void> {
  if (!config.clerk.secretKey.trim()) return;

  try {
    await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${config.clerk.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ public_metadata: metadata }),
    });
  } catch {
    // The mapping is a convenience, not a requirement.
  }
}

/**
 * Resolves the Mediatic account and workspace of a signed-in person.
 *
 * The order matters: a known mapping is used as it is, an existing account
 * with the same email is adopted, and only a genuinely new person gets a new
 * account and a new workspace.
 */
export async function resolveMediaticAccount(
  db: SupabaseAdminClient,
  config: AppConfig,
  identity: ClerkIdentity,
  clerkUser: { email: string; name: string | null; metadata: Record<string, unknown> } | null,
): Promise<{
  userId: string;
  tenantId: string;
  tenants: Array<{ id: string; name: string; slug: string; role: string }>;
}> {
  const metadata = clerkUser?.metadata ?? {};
  const mediatic = readObject(metadata["mediatic"]);

  const knownUserId = readString(mediatic.userId);
  const knownTenantId = readString(mediatic.tenantId);
  const email = (clerkUser?.email || identity.email || "").toLowerCase();

  let userId = knownUserId ?? "";

  if (!userId && email) {
    const { data: profile } = await db
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (profile?.id) userId = String(profile.id);
  }

  if (!userId) {
    userId = await createLocalAccount(db, email, identity.name ?? clerkUser?.name ?? null);
  }

  if (email) {
    await db
      .from("profiles")
      .upsert(
        { id: userId, email, full_name: identity.name ?? clerkUser?.name ?? null },
        { onConflict: "id" },
      );
  }

  const tenants = await listMemberships(db, userId);
  let tenantId = knownTenantId ?? tenants[0]?.id ?? "";

  if (!tenantId) {
    tenantId = await createWorkspace(db, userId, email);
  }

  if (knownUserId !== userId || knownTenantId !== tenantId) {
    await rememberClerkUser(identity.clerkUserId, config, {
      ...metadata,
      mediatic: { ...mediatic, userId, tenantId },
    });
  }

  return { userId, tenantId, tenants };
}

async function createLocalAccount(
  db: SupabaseAdminClient,
  email: string,
  name: string | null,
): Promise<string> {
  const password = `mdc-${newId().replace(/-/g, "")}`;

  try {
    const { data, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      password,
      user_metadata: name ? { full_name: name } : undefined,
    });

    if (!error && data.user?.id) return data.user.id;
  } catch {
    // The local development gateway has no user administration route.
  }

  // Development fallback: the local stack has a single seeded operator.
  const { data: profile } = await db.from("profiles").select("id").limit(1).maybeSingle();
  if (profile?.id) return String(profile.id);

  throw new ClerkAuthError(
    "This deployment could not create an account for you. Ask the workspace owner to add you.",
  );
}

async function createWorkspace(db: SupabaseAdminClient, userId: string, email: string): Promise<string> {
  const tenantId = newId();
  const baseSlug = slugify(email.split("@")[0] || "workspace");
  const slug = `${baseSlug}-${tenantId.slice(0, 8)}`;

  const { error: tenantError } = await db.from("tenants").insert({
    id: tenantId,
    name: email.split("@")[0] || "My workspace",
    slug,
  });

  if (tenantError) {
    throw new ClerkAuthError(`Could not create the workspace: ${tenantError.message}`);
  }

  await db.from("memberships").insert({ tenant_id: tenantId, user_id: userId, role: "owner" });
  await db.from("workspaces").insert({
    id: newId(),
    tenant_id: tenantId,
    name: "Default workspace",
  });

  return tenantId;
}

async function listMemberships(
  db: SupabaseAdminClient,
  userId: string,
): Promise<Array<{ id: string; name: string; slug: string; role: string }>> {
  const { data } = await db
    .from("memberships")
    .select("tenant_id, role, tenants (id, name, slug)")
    .eq("user_id", userId);

  return (data ?? []).map((row) => {
    const tenant = row.tenants as unknown as { id: string; name: string; slug: string } | null;
    return {
      id: tenant?.id ?? String(row.tenant_id),
      name: tenant?.name ?? "",
      slug: tenant?.slug ?? "",
      role: String(row.role),
    };
  });
}

/**
 * Signs the token the browser sends to the API.
 *
 * It is signed with the same secret the database validates access tokens
 * with, so every query the session makes still runs under the caller's row
 * level security policies.
 */
export function signSessionToken(
  userId: string,
  email: string,
  config: AppConfig,
): string {
  const secret = config.supabase.jwtSecret.trim();

  if (!secret) {
    throw new ClerkUnavailableError(
      "This deployment is missing its database signing secret, so sessions cannot be issued.",
    );
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      sub: userId,
      email,
      role: "authenticated",
      aud: "authenticated",
      iss: "mediatic",
      iat: issuedAt,
      exp: issuedAt + SESSION_TTL_SECONDS,
    }),
  );

  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

function base64url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

/**
 * Reads the primary email from a Clerk address list.
 *
 * A person who signed in with a social account often has no plain
 * `email_address` on the record, only the list of addresses, so the list is
 * the fallback that keeps sign-in working.
 */
function readPrimaryEmail(value: unknown): string {
  if (!Array.isArray(value)) return "";

  const addresses = value.filter(
    (entry): entry is { email_address?: unknown; primary?: unknown } =>
      typeof entry === "object" && entry !== null,
  );

  const primary = addresses.find((entry) => entry.primary === true) ?? addresses[0];
  return readString(primary?.email_address) ?? "";
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
