import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "@mediatic/config";

const validEnv: NodeJS.ProcessEnv = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};

describe("configuration", () => {
  it("loads a minimal development configuration", () => {
    const config = loadConfig(validEnv);
    expect(config.env).toBe("development");
    expect(config.supabase.url).toBe("https://example.supabase.co");
  });

  it("rejects a missing supabase url", () => {
    expect(() => loadConfig({ ...validEnv, SUPABASE_URL: undefined })).toThrow(ConfigError);
  });

  it("requires an encryption key outside development", () => {
    expect(() => loadConfig({ ...validEnv, APP_ENV: "production" })).toThrow(/ENCRYPTION_KEY/);
  });

  it("requires pretty logging to be off outside development", () => {
    const key = Buffer.alloc(32).toString("base64");
    expect(() =>
      loadConfig({ ...validEnv, APP_ENV: "production", ENCRYPTION_KEY: key, LOG_PRETTY: "true" }),
    ).toThrow(/LOG_PRETTY/);
  });

  it("refuses development-only settings in production", () => {
    const production: NodeJS.ProcessEnv = {
      ...validEnv,
      APP_ENV: "production",
      ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
      N8N_API_KEY: "n8n-key",
      METRICS_AUTH_TOKEN: "metrics-token",
    };

    expect(() => loadConfig(production)).not.toThrow();
    expect(() => loadConfig({ ...production, DEV_USER_EMAIL: "operator@mediatic.local" })).toThrow(
      /DEV_USER_EMAIL must not be set in production/,
    );
    expect(() => loadConfig({ ...production, SEED_DEV_DATA: "true" })).toThrow(
      /SEED_DEV_DATA must not be set in production/,
    );
    expect(() => loadConfig({ ...production, DEV_USER_PASSWORD: "" })).not.toThrow();
  });

  it("allows development-only settings outside production", () => {
    expect(() =>
      loadConfig({ ...validEnv, DEV_USER_EMAIL: "operator@mediatic.local", SEED_DEV_DATA: "true" }),
    ).not.toThrow();
  });

  it("validates the encryption key length", () => {
    expect(() =>
      loadConfig({ ...validEnv, ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") }),
    ).toThrow(/32 bytes/);
  });

  it("discovers additional model providers from the environment", () => {
    const config = loadConfig({
      ...validEnv,
      AI_PROVIDER_DEEPSEEK_API_KEY: "ds-key",
      AI_PROVIDER_DEEPSEEK_MODEL: "deepseek-chat",
      AI_PROVIDER_MINIMAX_API_KEY: "mm-key",
    });

    expect(config.ai.providers.deepseek?.apiKey).toBe("ds-key");
    expect(config.ai.providers.deepseek?.model).toBe("deepseek-chat");
    expect(config.ai.providers.minimax?.apiKey).toBe("mm-key");
  });

  it("parses allowed origins as a list", () => {
    const config = loadConfig({
      ...validEnv,
      ALLOWED_ORIGINS: "http://localhost:5173, https://app.mediatic.example",
    });
    expect(config.http.allowedOrigins).toEqual([
      "http://localhost:5173",
      "https://app.mediatic.example",
    ]);
  });

  it("parses OAUTH_ENDPOINT_OVERRIDES", () => {
    const config = loadConfig({
      ...validEnv,
      OAUTH_ENDPOINT_OVERRIDES: JSON.stringify({
        Meta: {
          authorizationUrl: "https://auth.example.com/meta/authorize",
          tokenUrl: "https://auth.example.com/meta/token",
          scopes: ["pages_show_list", "ads_read"],
        },
      }),
    });

    expect(config.oauth.overrides.meta?.authorizationUrl).toBe(
      "https://auth.example.com/meta/authorize",
    );
    expect(config.oauth.overrides.meta?.tokenUrl).toBe("https://auth.example.com/meta/token");
    expect(config.oauth.overrides.meta?.scopes).toEqual(["pages_show_list", "ads_read"]);
  });

  it("rejects a malformed OAUTH_ENDPOINT_OVERRIDES instead of ignoring it", () => {
    expect(() =>
      loadConfig({ ...validEnv, OAUTH_ENDPOINT_OVERRIDES: "not-json" }),
    ).toThrow(/OAUTH_ENDPOINT_OVERRIDES/);
    expect(() => loadConfig({ ...validEnv, OAUTH_ENDPOINT_OVERRIDES: "[]" })).toThrow(
      /OAUTH_ENDPOINT_OVERRIDES/,
    );
  });

  it("rejects an override endpoint that is not http or https", () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        OAUTH_ENDPOINT_OVERRIDES: JSON.stringify({
          meta: { tokenUrl: "ftp://auth.example.com/meta/token" },
        }),
      }),
    ).toThrow(/must use http or https/);
  });

  it("rejects a plain http override for a non-loopback host", () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        OAUTH_ENDPOINT_OVERRIDES: JSON.stringify({
          meta: { tokenUrl: "http://auth.example.com/meta/token" },
        }),
      }),
    ).toThrow(/must use https/);
  });

  it("accepts a plain http override for a loopback host", () => {
    const config = loadConfig({
      ...validEnv,
      OAUTH_ENDPOINT_OVERRIDES: JSON.stringify({
        meta: { tokenUrl: "http://127.0.0.1:9999/meta/token" },
      }),
    });

    expect(config.oauth.overrides.meta?.tokenUrl).toBe("http://127.0.0.1:9999/meta/token");
  });

  it("strips a trailing slash from the OAuth redirect base URL", () => {
    const config = loadConfig({
      ...validEnv,
      OAUTH_REDIRECT_BASE_URL: "https://api.example.com/",
    });

    expect(config.oauth.redirectBaseUrl).toBe("https://api.example.com");
  });

  it("accepts an empty OAUTH_REDIRECT_BASE_URL and falls back to the API base URL", () => {
    const config = loadConfig({
      ...validEnv,
      OAUTH_REDIRECT_BASE_URL: "",
      API_BASE_URL: "https://api.example.com",
    });

    expect(config.oauth.redirectBaseUrl).toBe("https://api.example.com");
    expect(config.oauth.redirectBaseUrl).toBe(config.http.apiBaseUrl);
  });
});
