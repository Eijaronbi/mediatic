import { describe, expect, it } from "vitest";
import { IntegrationRegistry } from "@mediatic/integrations";
import { loadConfig } from "@mediatic/config";
import type { AppConfig } from "@mediatic/config";

const baseEnv: NodeJS.ProcessEnv = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};

function config(): AppConfig {
  return loadConfig(baseEnv);
}

describe("integration registry", () => {
  it("registers every direct platform ahead of aggregators", () => {
    const registry = new IntegrationRegistry(config());
    const ordered = registry.all().map((entry) => entry.adapter.provider);

    const directProviders = ["meta", "google", "tiktok", "linkedin", "x", "pinterest", "reddit", "snapchat", "whatsapp"];
    for (const provider of directProviders) {
      expect(ordered.indexOf(provider)).toBeGreaterThanOrEqual(0);
      expect(ordered.indexOf(provider)).toBeLessThan(ordered.indexOf("ayrshare"));
    }
  });

  it("keeps aggregators ahead of infrastructure fallbacks", () => {
    const registry = new IntegrationRegistry(config());
    const ordered = registry.all().map((entry) => entry.adapter.provider);
    expect(ordered.indexOf("ayrshare")).toBeLessThan(ordered.indexOf("nango"));
  });

  it("resolves a direct platform tool to the platform adapter", () => {
    const registry = new IntegrationRegistry(config());
    const resolved = registry.resolveTool("publish_post");
    expect(resolved.tier).toBe("direct");
  });

  it("resolves a qualified tool to the named provider", () => {
    const registry = new IntegrationRegistry(config());
    const resolved = registry.resolveTool("ayrshare.publish_post");
    expect(resolved.adapter.provider).toBe("ayrshare");
    expect(resolved.tier).toBe("aggregator");
  });

  it("rejects unknown tools", () => {
    const registry = new IntegrationRegistry(config());
    expect(() => registry.resolveTool("does_not_exist")).toThrow(/Unknown tool/);
  });
});
