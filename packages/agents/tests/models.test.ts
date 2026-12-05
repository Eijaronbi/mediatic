import { describe, expect, it } from "vitest";
import { parseModelReference } from "@mediatic/agents";
import { findCatalogEntry, OPENAI_COMPATIBLE_CATALOG } from "@mediatic/agents";

describe("model reference parsing", () => {
  it("routes claude models to anthropic", () => {
    expect(parseModelReference("claude-sonnet-5-5")).toEqual({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
    });
  });

  it("routes gpt models to openai", () => {
    expect(parseModelReference("gpt-6.2-astra").provider).toBe("openai");
  });

  it("keeps the vendor prefix for openai-compatible models", () => {
    expect(parseModelReference("deepseek:deepseek-chat")).toEqual({
      provider: "openai-compatible",
      model: "deepseek-chat",
      providerId: "deepseek",
    });
  });

  it("recognises minimax prefixes", () => {
    expect(parseModelReference("minimax:MiniMax-M2").providerId).toBe("minimax");
  });

  it("falls back to the compatible variant for unknown models", () => {
    expect(parseModelReference("llama-3.3-70b").provider).toBe("openai-compatible");
  });
});

describe("openai-compatible catalog", () => {
  it("includes the commonly requested vendors", () => {
    const ids = OPENAI_COMPATIBLE_CATALOG.map((entry) => entry.id);
    expect(ids).toContain("deepseek");
    expect(ids).toContain("minimax");
    expect(ids).toContain("groq");
    expect(ids).toContain("openrouter");
    expect(ids).toContain("ollama");
    expect(ids).toContain("vllm");
  });

  it("marks local runtimes as not requiring an api key", () => {
    expect(findCatalogEntry("ollama")?.requiresApiKey).toBe(false);
    expect(findCatalogEntry("vllm")?.requiresApiKey).toBe(false);
  });
});
