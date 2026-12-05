import { z } from "zod";

export const APP_ENVIRONMENTS = ["development", "staging", "production"] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((value) =>
    typeof value === "boolean" ? value : ["1", "true", "yes", "on"].includes(value.toLowerCase()),
  );

const csv = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean)
      : [],
  );

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(APP_ENVIRONMENTS).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_BASE_URL: z.string().url().default("http://localhost:4000"),
  WEB_BASE_URL: z.string().url().default("http://localhost:5173"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  LOG_PRETTY: booleanish.default(false),
  METRICS_AUTH_TOKEN: z.string().default(""),
  ALLOWED_ORIGINS: csv,

  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SUPABASE_DB_URL: z.string().default(""),

  REDIS_URL: z.string().default("redis://localhost:6379"),

  N8N_BASE_URL: z.string().url().default("http://localhost:5678"),
  N8N_API_KEY: z.string().default(""),
  N8N_WEBHOOK_BASE_URL: z.string().url().default("http://localhost:5678/webhook"),

  ENCRYPTION_KEY: z.string().default(""),

  ANTHROPIC_API_KEY: z.string().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  OPENAI_MODEL: z.string().default("gpt-6.2-astra"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-2.6"),
  GOOGLE_AI_API_KEY: z.string().default(""),
  GOOGLE_AI_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com/v1beta"),
  GOOGLE_AI_MODEL: z.string().default("gemini-2.5-pro"),
  GOOGLE_AI_IMAGE_MODEL: z.string().default("gemini-2.5-flash-image"),

  AYRSHARE_API_KEY: z.string().default(""),
  UPLOAD_POST_API_KEY: z.string().default(""),
  NANGO_SECRET_KEY: z.string().default(""),
  NANGO_INTEGRATION_ID: z.string().default(""),

  META_APP_ID: z.string().default(""),
  META_APP_SECRET: z.string().default(""),
  META_GRAPH_VERSION: z.string().default("v21.0"),
  META_AD_ACCOUNT_ID: z.string().default(""),

  GOOGLE_ADS_DEVELOPER_TOKEN: z.string().default(""),
  GOOGLE_ADS_LOGIN_CUSTOMER_ID: z.string().default(""),
  GOOGLE_OAUTH_CLIENT_ID: z.string().default(""),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().default(""),

  TIKTOK_CLIENT_KEY: z.string().default(""),
  TIKTOK_CLIENT_SECRET: z.string().default(""),

  LINKEDIN_CLIENT_ID: z.string().default(""),
  LINKEDIN_CLIENT_SECRET: z.string().default(""),
  LINKEDIN_ORGANIZATION_ID: z.string().default(""),

  X_API_KEY: z.string().default(""),
  X_API_SECRET: z.string().default(""),
  X_BEARER_TOKEN: z.string().default(""),

  PINTEREST_APP_ID: z.string().default(""),
  PINTEREST_APP_SECRET: z.string().default(""),

  REDDIT_CLIENT_ID: z.string().default(""),
  REDDIT_CLIENT_SECRET: z.string().default(""),

  SNAP_CLIENT_ID: z.string().default(""),
  SNAP_CLIENT_SECRET: z.string().default(""),

  WHATSAPP_PHONE_NUMBER_ID: z.string().default(""),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().default(""),
  WHATSAPP_ACCESS_TOKEN: z.string().default(""),

  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().default(""),
  OTEL_SERVICE_NAME: z.string().default("mediatic-api"),
  SENTRY_DSN: z.string().default(""),

  /**
   * JSON object that overrides provider OAuth endpoints and scopes, for
   * example {"meta":{"authorizationUrl":"https://..."}}. Provider endpoints
   * move; this keeps a deployment correctable without a code change.
   */
  OAUTH_ENDPOINT_OVERRIDES: z.string().default(""),
  /**
   * Public URL of the API, used to derive the OAuth redirect URI. Optional:
   * when it is empty the API base URL is used instead.
   */
  OAUTH_REDIRECT_BASE_URL: z
    .string()
    .default("")
    .refine(
      (value) => value === "" || /^https?:\/\/.+/i.test(value),
      "OAUTH_REDIRECT_BASE_URL must be an http(s) URL",
    ),
});

export type RawEnv = z.infer<typeof baseSchema>;

export interface AiProviderConfig {
  id: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  headers?: Record<string, string>;
}

export interface AppConfig {
  env: AppEnvironment;
  nodeEnv: "development" | "test" | "production";
  isProduction: boolean;
  isStaging: boolean;
  http: { host: string; port: number; apiBaseUrl: string; webBaseUrl: string; allowedOrigins: string[] };
  logging: { level: RawEnv["LOG_LEVEL"]; pretty: boolean };
  metrics: { authToken: string };
  supabase: { url: string; anonKey: string; serviceRoleKey: string; dbUrl: string };
  redis: { url: string };
  n8n: { baseUrl: string; apiKey: string; webhookBaseUrl: string };
  encryption: { key: string };
  ai: {
    anthropic: { apiKey: string; model: string };
    openai: { apiKey: string; baseUrl: string; model: string; imageModel: string };
    google: { apiKey: string; baseUrl: string; model: string; imageModel: string };
    /**
     * Every configured model backend, keyed by provider id. Includes
     * OpenAI-compatible vendors such as deepseek, minimax, groq, openrouter
     * and any self-hosted endpoint.
     */
    providers: Record<string, AiProviderConfig>;
  };
  providers: {
    ayrshare: { apiKey: string };
    uploadPost: { apiKey: string };
    nango: { secretKey: string; integrationId: string };
    meta: { appId: string; appSecret: string; graphVersion: string; adAccountId: string };
    googleAds: { developerToken: string; loginCustomerId: string };
    google: { oauthClientId: string; oauthClientSecret: string };
    tiktok: { clientKey: string; clientSecret: string };
    linkedin: { clientId: string; clientSecret: string; organizationId: string };
    x: { apiKey: string; apiSecret: string; bearerToken: string };
    pinterest: { appId: string; appSecret: string };
    reddit: { clientId: string; clientSecret: string };
    snap: { clientId: string; clientSecret: string };
    whatsapp: { phoneNumberId: string; businessAccountId: string; accessToken: string };
  };
  observability: { otlpEndpoint: string; serviceName: string; sentryDsn: string };
  oauth: {
    /** Per-provider endpoint and scope overrides. */
    overrides: Record<string, OAuthEndpointOverride>;
    /** Public API origin used to derive the OAuth redirect URI. */
    redirectBaseUrl: string;
  };
}

export interface OAuthEndpointOverride {
  authorizationUrl?: string;
  tokenUrl?: string;
  scopes?: string[];
}

export class ConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid configuration:\n- ${issues.join("\n- ")}`);
    this.name = "ConfigError";
    this.issues = issues;
  }
}

function isProductionLike(env: AppEnvironment): boolean {
  return env === "production" || env === "staging";
}

/**
 * Discovers additional model backends from the environment.
 *
 * Convention: AI_PROVIDER_<ID>_API_KEY, AI_PROVIDER_<ID>_BASE_URL,
 * AI_PROVIDER_<ID>_MODEL and AI_PROVIDER_<ID>_HEADERS (JSON).
 * This makes any OpenAI-compatible vendor configurable without a code
 * change, for example AI_PROVIDER_DEEPSEEK_API_KEY.
 */
function discoverAiProviders(source: NodeJS.ProcessEnv): Record<string, AiProviderConfig> {
  const discovered: Record<string, AiProviderConfig> = {};

  for (const [key, value] of Object.entries(source)) {
    const match = /^AI_PROVIDER_([A-Z0-9]+)_(API_KEY|BASE_URL|MODEL|HEADERS)$/.exec(key);
    if (!match || value === undefined || value === "") continue;

    const id = (match[1] as string).toLowerCase();
    const field = match[2] as "API_KEY" | "BASE_URL" | "MODEL" | "HEADERS";
    const entry = discovered[id] ?? { id };

    if (field === "API_KEY") entry.apiKey = value;
    if (field === "BASE_URL") entry.baseUrl = value;
    if (field === "MODEL") entry.model = value;
    if (field === "HEADERS") {
      try {
        const parsed = JSON.parse(value) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          entry.headers = parsed as Record<string, string>;
        }
      } catch {
        // A malformed header override must not prevent startup; the provider
        // is simply used without the extra headers.
      }
    }

    discovered[id] = entry;
  }

  return discovered;
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = baseSchema.safeParse(source);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
  }

  const raw = parsed.data;
  const appEnv = raw.APP_ENV;
  const issues: string[] = [];

  if (isProductionLike(appEnv)) {
    if (!raw.ENCRYPTION_KEY) issues.push("ENCRYPTION_KEY is required outside development");
    if (raw.LOG_PRETTY) issues.push("LOG_PRETTY must be false outside development");
    if (!raw.N8N_API_KEY) issues.push("N8N_API_KEY is required outside development");
    if (!raw.REDIS_URL.startsWith("rediss://") && !raw.REDIS_URL.startsWith("redis://")) {
      issues.push("REDIS_URL must be a valid redis connection string");
    }
    if (!raw.METRICS_AUTH_TOKEN) issues.push("METRICS_AUTH_TOKEN is required outside development");
  }

  if (raw.ENCRYPTION_KEY) {
    const decoded = Buffer.from(raw.ENCRYPTION_KEY, "base64");
    if (decoded.length !== 32) issues.push("ENCRYPTION_KEY must be 32 bytes base64 encoded");
  }

  if (issues.length > 0) throw new ConfigError(issues);

  return {
    env: appEnv,
    nodeEnv: raw.NODE_ENV,
    isProduction: appEnv === "production",
    isStaging: appEnv === "staging",
    http: {
      host: raw.HOST,
      port: raw.PORT,
      apiBaseUrl: raw.API_BASE_URL,
      webBaseUrl: raw.WEB_BASE_URL,
      allowedOrigins: raw.ALLOWED_ORIGINS,
    },
    logging: { level: raw.LOG_LEVEL, pretty: raw.LOG_PRETTY },
    metrics: { authToken: raw.METRICS_AUTH_TOKEN },
    supabase: {
      url: raw.SUPABASE_URL,
      anonKey: raw.SUPABASE_ANON_KEY,
      serviceRoleKey: raw.SUPABASE_SERVICE_ROLE_KEY,
      dbUrl: raw.SUPABASE_DB_URL,
    },
    redis: { url: raw.REDIS_URL },
    n8n: { baseUrl: raw.N8N_BASE_URL, apiKey: raw.N8N_API_KEY, webhookBaseUrl: raw.N8N_WEBHOOK_BASE_URL },
    encryption: { key: raw.ENCRYPTION_KEY },
    ai: {
      anthropic: { apiKey: raw.ANTHROPIC_API_KEY, model: raw.ANTHROPIC_MODEL },
      openai: {
        apiKey: raw.OPENAI_API_KEY,
        baseUrl: raw.OPENAI_BASE_URL,
        model: raw.OPENAI_MODEL,
        imageModel: raw.OPENAI_IMAGE_MODEL,
      },
      google: {
        apiKey: raw.GOOGLE_AI_API_KEY,
        baseUrl: raw.GOOGLE_AI_BASE_URL,
        model: raw.GOOGLE_AI_MODEL,
        imageModel: raw.GOOGLE_AI_IMAGE_MODEL,
      },
      providers: {
        openai: {
          id: "openai",
          apiKey: raw.OPENAI_API_KEY,
          baseUrl: raw.OPENAI_BASE_URL,
          model: raw.OPENAI_MODEL,
        },
        ...(raw.ANTHROPIC_API_KEY
          ? { anthropic: { id: "anthropic", apiKey: raw.ANTHROPIC_API_KEY, model: raw.ANTHROPIC_MODEL } }
          : {}),
        ...(raw.GOOGLE_AI_API_KEY
          ? { google: { id: "google", apiKey: raw.GOOGLE_AI_API_KEY, baseUrl: raw.GOOGLE_AI_BASE_URL, model: raw.GOOGLE_AI_MODEL } }
          : {}),
        ...discoverAiProviders(source),
      },
    },
    providers: {
      ayrshare: { apiKey: raw.AYRSHARE_API_KEY },
      uploadPost: { apiKey: raw.UPLOAD_POST_API_KEY },
      nango: { secretKey: raw.NANGO_SECRET_KEY, integrationId: raw.NANGO_INTEGRATION_ID },
      meta: {
        appId: raw.META_APP_ID,
        appSecret: raw.META_APP_SECRET,
        graphVersion: raw.META_GRAPH_VERSION,
        adAccountId: raw.META_AD_ACCOUNT_ID,
      },
      googleAds: {
        developerToken: raw.GOOGLE_ADS_DEVELOPER_TOKEN,
        loginCustomerId: raw.GOOGLE_ADS_LOGIN_CUSTOMER_ID,
      },
      google: {
        oauthClientId: raw.GOOGLE_OAUTH_CLIENT_ID,
        oauthClientSecret: raw.GOOGLE_OAUTH_CLIENT_SECRET,
      },
      tiktok: { clientKey: raw.TIKTOK_CLIENT_KEY, clientSecret: raw.TIKTOK_CLIENT_SECRET },
      linkedin: {
        clientId: raw.LINKEDIN_CLIENT_ID,
        clientSecret: raw.LINKEDIN_CLIENT_SECRET,
        organizationId: raw.LINKEDIN_ORGANIZATION_ID,
      },
      x: { apiKey: raw.X_API_KEY, apiSecret: raw.X_API_SECRET, bearerToken: raw.X_BEARER_TOKEN },
      pinterest: { appId: raw.PINTEREST_APP_ID, appSecret: raw.PINTEREST_APP_SECRET },
      reddit: { clientId: raw.REDDIT_CLIENT_ID, clientSecret: raw.REDDIT_CLIENT_SECRET },
      snap: { clientId: raw.SNAP_CLIENT_ID, clientSecret: raw.SNAP_CLIENT_SECRET },
      whatsapp: {
        phoneNumberId: raw.WHATSAPP_PHONE_NUMBER_ID,
        businessAccountId: raw.WHATSAPP_BUSINESS_ACCOUNT_ID,
        accessToken: raw.WHATSAPP_ACCESS_TOKEN,
      },
    },
    observability: {
      otlpEndpoint: raw.OTEL_EXPORTER_OTLP_ENDPOINT,
      serviceName: raw.OTEL_SERVICE_NAME,
      sentryDsn: raw.SENTRY_DSN,
    },
    oauth: {
      overrides: parseOAuthOverrides(raw.OAUTH_ENDPOINT_OVERRIDES),
      redirectBaseUrl: stripTrailingSlash(raw.OAUTH_REDIRECT_BASE_URL || raw.API_BASE_URL),
    },
  };
}

/** Removes trailing slashes so a joined path never doubles them. */
function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

/**
 * Reads the provider OAuth endpoint overrides.
 *
 * A malformed value is a configuration error, not a silent default: an
 * operator who sets an override expects it to be used, and a typo must not
 * silently send an authorization code to the default endpoint.
 */
function parseOAuthOverrides(raw: string): Record<string, OAuthEndpointOverride> {
  if (!raw.trim()) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("OAUTH_ENDPOINT_OVERRIDES must be a JSON object");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("OAUTH_ENDPOINT_OVERRIDES must be a JSON object");
  }

  const overrides: Record<string, OAuthEndpointOverride> = {};

  for (const [provider, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    const override: OAuthEndpointOverride = {};

    if (typeof entry.authorizationUrl === "string") {
      override.authorizationUrl = assertEndpointUrl(entry.authorizationUrl, "authorizationUrl");
    }
    if (typeof entry.tokenUrl === "string") {
      override.tokenUrl = assertEndpointUrl(entry.tokenUrl, "tokenUrl");
    }
    if (Array.isArray(entry.scopes)) {
      override.scopes = entry.scopes.filter((scope): scope is string => typeof scope === "string");
    }

    overrides[provider.toLowerCase()] = override;
  }

  return overrides;
}

/**
 * An override points the token exchange at another host, so it must be an
 * absolute http(s) URL. Only a loopback host may use plain http.
 */
function assertEndpointUrl(value: string, field: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`OAUTH_ENDPOINT_OVERRIDES ${field} must be an absolute URL`);
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`OAUTH_ENDPOINT_OVERRIDES ${field} must use http or https`);
  }

  if (url.protocol === "http:" && !isLoopbackHost(url.hostname)) {
    throw new Error(`OAUTH_ENDPOINT_OVERRIDES ${field} must use https`);
  }

  return url.toString();
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".localhost")
  );
}
