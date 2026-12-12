import { describe, expect, it } from "vitest";
import {
  clerkIssuerFromKey,
  isClerkConfigured,
  resolveClerkIssuer,
  signSessionToken,
} from "../src/lib/clerk.js";
import type { AppConfig } from "@mediatic/config";

function config(overrides: Partial<AppConfig["clerk"]> = {}): AppConfig {
  return {
    clerk: {
      publishableKey: "pk_test_ZXhhbXBsZS1tZWRpYXRpYy5jbGVyay5hY2NvdW50cy5kZXYk",
      secretKey: "",
      issuer: "",
      ...overrides,
    },
    supabase: {
      url: "http://127.0.0.1:9999",
      anonKey: "anon",
      serviceRoleKey: "service",
      dbUrl: "",
      jwtSecret: "a-signing-secret-that-is-long-enough",
    },
  } as AppConfig;
}

describe("clerk issuer", () => {
  it("reads the frontend API origin out of a publishable key", () => {
    expect(clerkIssuerFromKey("pk_test_ZXhhbXBsZS1tZWRpYXRpYy5jbGVyay5hY2NvdW50cy5kZXYk")).toBe(
      "https://example-mediatic.clerk.accounts.dev",
    );
  });

  it("keeps a publishable key that is not a key at all out of the way", () => {
    expect(clerkIssuerFromKey("")).toBe("");
    expect(clerkIssuerFromKey("not-a-key")).toBe("");
  });

  it("prefers an explicitly configured issuer", () => {
    expect(resolveClerkIssuer(config({ issuer: "https://mediatic.clerk.accounts.dev/" }))).toBe(
      "https://mediatic.clerk.accounts.dev",
    );
  });
});

describe("clerk configuration", () => {
  it("is configured when a publishable key is present", () => {
    expect(isClerkConfigured(config())).toBe(true);
    expect(isClerkConfigured(config({ publishableKey: "" }))).toBe(false);
  });
});

describe("session token", () => {
  it("signs a token the database accepts", () => {
    const token = signSessionToken("user-1", "owner@mediatic.local", config());
    const [header, payload, signature] = token.split(".");

    expect(header).toBeTruthy();
    expect(signature).toBeTruthy();

    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;

    expect(claims.sub).toBe("user-1");
    expect(claims.email).toBe("owner@mediatic.local");
    expect(claims.role).toBe("authenticated");
    expect(claims.aud).toBe("authenticated");
    expect(typeof claims.exp).toBe("number");
  });

  it("refuses to sign when the deployment has no signing secret", () => {
    const withoutSecret = config();
    withoutSecret.supabase.jwtSecret = "";

    expect(() => signSessionToken("user-1", "owner@mediatic.local", withoutSecret)).toThrow(
      /signing secret/,
    );
  });
});
