import { createHash, randomBytes } from "node:crypto";
import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "./http.js";
import { DIRECT_PLATFORM_DESCRIPTORS } from "./direct/platforms.js";
import type { OAuthClientKey, OAuthDescriptor, PlatformDescriptor } from "./direct/types.js";

export interface OAuthClientCredentials {
  clientId: string;
  clientSecret?: string;
}

export interface OAuthTokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scopes?: string[];
  tokenType?: string;
  raw?: Record<string, unknown>;
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
}

/**
 * OAuth 2.0 authorization-code support for the direct platform adapters.
 *
 * Every provider is expressed through one descriptor, so adding or correcting
 * a provider is a data change, not a code change. Endpoints and scopes can
 * also be overridden per deployment through OAUTH_ENDPOINT_OVERRIDES.
 */
export function resolveOAuthClient(
  client: OAuthClientKey,
  config: AppConfig,
): OAuthClientCredentials | null {
  const providers = config.providers;

  switch (client) {
    case "meta":
      return providers.meta.appId
        ? { clientId: providers.meta.appId, clientSecret: providers.meta.appSecret || undefined }
        : null;
    case "google":
      return providers.google.oauthClientId
        ? {
            clientId: providers.google.oauthClientId,
            clientSecret: providers.google.oauthClientSecret || undefined,
          }
        : null;
    case "tiktok":
      return providers.tiktok.clientKey
        ? { clientId: providers.tiktok.clientKey, clientSecret: providers.tiktok.clientSecret || undefined }
        : null;
    case "linkedin":
      return providers.linkedin.clientId
        ? {
            clientId: providers.linkedin.clientId,
            clientSecret: providers.linkedin.clientSecret || undefined,
          }
        : null;
    case "x":
      return providers.x.apiKey
        ? { clientId: providers.x.apiKey, clientSecret: providers.x.apiSecret || undefined }
        : null;
    case "pinterest":
      return providers.pinterest.appId
        ? {
            clientId: providers.pinterest.appId,
            clientSecret: providers.pinterest.appSecret || undefined,
          }
        : null;
    case "reddit":
      return providers.reddit.clientId
        ? {
            clientId: providers.reddit.clientId,
            clientSecret: providers.reddit.clientSecret || undefined,
          }
        : null;
    case "snapchat":
      return providers.snap.clientId
        ? { clientId: providers.snap.clientId, clientSecret: providers.snap.clientSecret || undefined }
        : null;
    default:
      return null;
  }
}

/**
 * Names of the environment variables a provider needs before it can be used.
 * The console and the preflight script both surface this list, so an operator
 * always knows exactly what is still missing.
 */
export function requiredEnvFor(
  client: OAuthClientKey,
  config: AppConfig,
): string[] {
  const providers = config.providers;

  switch (client) {
    case "meta":
      return ["META_APP_ID", "META_APP_SECRET"].filter(
        (name) => !(name === "META_APP_ID" ? providers.meta.appId : providers.meta.appSecret),
      );
    case "google":
      return ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"].filter(
        (name) =>
          !(name === "GOOGLE_OAUTH_CLIENT_ID"
            ? providers.google.oauthClientId
            : providers.google.oauthClientSecret),
      );
    case "tiktok":
      return ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"].filter(
        (name) =>
          !(name === "TIKTOK_CLIENT_KEY" ? providers.tiktok.clientKey : providers.tiktok.clientSecret),
      );
    case "linkedin":
      return ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"].filter(
        (name) =>
          !(name === "LINKEDIN_CLIENT_ID"
            ? providers.linkedin.clientId
            : providers.linkedin.clientSecret),
      );
    case "x":
      return ["X_API_KEY", "X_API_SECRET"].filter(
        (name) => !(name === "X_API_KEY" ? providers.x.apiKey : providers.x.apiSecret),
      );
    case "pinterest":
      return ["PINTEREST_APP_ID", "PINTEREST_APP_SECRET"].filter(
        (name) =>
          !(name === "PINTEREST_APP_ID"
            ? providers.pinterest.appId
            : providers.pinterest.appSecret),
      );
    case "reddit":
      return ["REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET"].filter(
        (name) =>
          !(name === "REDDIT_CLIENT_ID" ? providers.reddit.clientId : providers.reddit.clientSecret),
      );
    case "snapchat":
      return ["SNAP_CLIENT_ID", "SNAP_CLIENT_SECRET"].filter(
        (name) => !(name === "SNAP_CLIENT_ID" ? providers.snap.clientId : providers.snap.clientSecret),
      );
    default:
      return [];
  }
}

export function oauthDescriptorFor(
  descriptor: PlatformDescriptor,
  config: AppConfig,
): OAuthDescriptor | undefined {
  if (!descriptor.oauth) return undefined;
  const override = config.oauth.overrides[descriptor.provider];
  if (!override) return descriptor.oauth;

  return {
    ...descriptor.oauth,
    authorizationUrl: override.authorizationUrl ?? descriptor.oauth.authorizationUrl,
    tokenUrl: override.tokenUrl ?? descriptor.oauth.tokenUrl,
    scopes: override.scopes ?? descriptor.oauth.scopes,
  };
}

/** The OAuth descriptor of a provider, with deployment overrides applied. */
export function oauthDescriptorForProvider(
  provider: string,
  config: AppConfig,
): OAuthDescriptor | undefined {
  const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find((entry) => entry.provider === provider);
  if (!descriptor) return undefined;
  return oauthDescriptorFor(descriptor, config);
}

export function createPkcePair(): PkcePair {
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function randomState(): string {
  return randomBytes(32).toString("base64url");
}

export function hashState(state: string): string {
  return createHash("sha256").update(state).digest("hex");
}

/**
 * Builds the provider authorization URL the tenant is redirected to.
 */
export function buildAuthorizationUrl(
  descriptor: PlatformDescriptor,
  config: AppConfig,
  options: {
    state: string;
    redirectUri: string;
    codeChallenge?: string;
    scopes?: string[];
  },
): string {
  const oauth = oauthDescriptorFor(descriptor, config);
  if (!oauth) {
    throw new AppError("NOT_IMPLEMENTED", `${descriptor.provider} does not support OAuth authorization`);
  }

  const credentials = resolveOAuthClient(oauth.client, config);
  if (!credentials) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      `${descriptor.provider} is not configured. Set ${requiredEnvFor(oauth.client, config).join(", ")}.`,
    );
  }

  const url = new URL(oauth.authorizationUrl);
  const scopes = options.scopes ?? oauth.scopes;

  url.searchParams.set(oauth.clientParam ?? "client_id", credentials.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("state", options.state);

  if (scopes.length > 0) url.searchParams.set("scope", scopes.join(" "));
  for (const [key, value] of Object.entries(oauth.authorizeParams ?? {})) {
    url.searchParams.set(key, value);
  }
  if (oauth.pkce && options.codeChallenge) {
    url.searchParams.set("code_challenge", options.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }

  return url.toString();
}

/**
 * Exchanges an authorization code for tokens.
 */
export async function exchangeAuthorizationCode(
  descriptor: PlatformDescriptor,
  config: AppConfig,
  options: { code: string; redirectUri: string; codeVerifier?: string },
): Promise<OAuthTokenSet> {
  const oauth = oauthDescriptorFor(descriptor, config);
  if (!oauth) {
    throw new AppError("NOT_IMPLEMENTED", `${descriptor.provider} does not support OAuth authorization`);
  }

  const credentials = resolveOAuthClient(oauth.client, config);
  if (!credentials) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      `${descriptor.provider} is not configured. Set ${requiredEnvFor(oauth.client, config).join(", ")}.`,
    );
  }

  const form = new URLSearchParams();
  form.set(oauth.clientParam ?? "client_id", credentials.clientId);
  form.set("grant_type", "authorization_code");
  form.set("code", options.code);
  form.set("redirect_uri", options.redirectUri);

  if (credentials.clientSecret) form.set("client_secret", credentials.clientSecret);
  if (options.codeVerifier) form.set("code_verifier", options.codeVerifier);

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  if (oauth.tokenAuth === "basic" && credentials.clientSecret) {
    headers.Authorization = `Basic ${basicAuthHeader(credentials.clientId, credentials.clientSecret)}`;
    form.delete("client_id");
    form.delete("client_secret");
  }

  const payload = await httpRequest<Record<string, unknown>>({
    method: "POST",
    url: oauth.tokenUrl,
    headers,
    body: form.toString(),
  }, { retries: 0, redirect: "manual" });

  return normalizeTokenSet(payload, oauth);
}

/**
 * Refreshes an access token using the stored refresh token.
 */
export async function refreshOAuthToken(
  descriptor: PlatformDescriptor,
  config: AppConfig,
  refreshToken: string,
): Promise<OAuthTokenSet> {
  const oauth = oauthDescriptorFor(descriptor, config);
  if (!oauth) {
    throw new AppError("NOT_IMPLEMENTED", `${descriptor.provider} does not support token refresh`);
  }
  if (!oauth.supportsRefresh) {
    throw new AppError(
      "NOT_IMPLEMENTED",
      `${descriptor.provider} does not issue refresh tokens. Reconnect the account instead.`,
    );
  }

  const credentials = resolveOAuthClient(oauth.client, config);
  if (!credentials) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      `${descriptor.provider} is not configured. Set ${requiredEnvFor(oauth.client, config).join(", ")}.`,
    );
  }

  const form = new URLSearchParams();
  form.set(oauth.clientParam ?? "client_id", credentials.clientId);
  form.set("grant_type", "refresh_token");
  form.set("refresh_token", refreshToken);
  if (credentials.clientSecret) form.set("client_secret", credentials.clientSecret);

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  if (oauth.tokenAuth === "basic" && credentials.clientSecret) {
    headers.Authorization = `Basic ${basicAuthHeader(credentials.clientId, credentials.clientSecret)}`;
    form.delete("client_id");
    form.delete("client_secret");
  }

  const payload = await httpRequest<Record<string, unknown>>({
    method: "POST",
    url: oauth.tokenUrl,
    headers,
    body: form.toString(),
  }, { retries: 0, redirect: "manual" });

  const normalized = normalizeTokenSet(payload, oauth);
  if (!normalized.refreshToken) normalized.refreshToken = refreshToken;
  return normalized;
}

function normalizeTokenSet(
  payload: Record<string, unknown>,
  oauth: OAuthDescriptor,
): OAuthTokenSet {
  const accessToken =
    firstString(payload, "access_token") ?? firstString(payload, "accessToken") ?? "";

  if (!accessToken) {
    throw new AppError("INTEGRATION_ERROR", `The ${oauth.client} token endpoint returned no access token`, {
      details: { fields: Object.keys(payload).slice(0, 12) },
      retryable: false,
    });
  }

  const expiresIn = firstNumber(payload, "expires_in") ?? firstNumber(payload, "expiresIn");
  const scopeValue = firstString(payload, "scope");

  return {
    accessToken,
    refreshToken:
      firstString(payload, "refresh_token") ?? firstString(payload, "refreshToken") ?? undefined,
    expiresIn,
    scopes: scopeValue ? scopeValue.split(/[\s,]+/).filter(Boolean) : undefined,
    tokenType: firstString(payload, "token_type") ?? undefined,
    raw: payload,
  };
}

/**
 * Builds an HTTP Basic credential.
 *
 * The client id and secret are form-urlencoded first, as RFC 6749 asks, so a
 * secret containing a colon or a non-ASCII character survives the round trip.
 */
function basicAuthHeader(clientId: string, clientSecret: string): string {
  const encoded = `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`;
  return Buffer.from(encoded, "utf8").toString("base64");
}

function firstString(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function firstNumber(payload: Record<string, unknown>, key: string): number | undefined {
  const value = payload[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}
