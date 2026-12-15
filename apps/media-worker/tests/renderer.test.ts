import { describe, expect, it } from "vitest";
import type { AppConfig } from "@mediatic/config";
import { Renderer } from "../src/renderer.js";
import type { MediaJob } from "../src/types.js";

function config(overrides: Partial<AppConfig["media"]> = {}): AppConfig {
  return {
    http: { apiBaseUrl: "http://localhost:4000" },
    media: {
      serviceToken: "token",
      storageDir: "/tmp/mediatic-media-test",
      renderCommand: "",
      renderProjectDir: "",
      renderTimeoutMs: 5_000,
      workerPollIntervalMs: 1_000,
      captureEnabled: true,
      maxUploadBytes: 1_000,
      ...overrides,
    },
  } as unknown as AppConfig;
}

function job(overrides: Partial<MediaJob["payload"]> = {}): MediaJob {
  return {
    id: "job-1",
    tenant_id: "tenant-1",
    workspace_id: null,
    kind: "media_image",
    attempts: 1,
    payload: { kind: "image", brief: "A calm product shot", ...overrides },
    created_at: new Date().toISOString(),
  };
}

describe("media renderer", () => {
  it("reports a clear reason when no renderer is configured", async () => {
    const renderer = new Renderer(config());

    const result = await renderer.render(job());

    expect(result.error).toContain("no renderer configured");
  });

  it("reports a clear reason when the project folder is missing", async () => {
    const renderer = new Renderer(config({ renderCommand: "remotion" }));

    const result = await renderer.render(job());

    expect(result.error).toContain("renderer project folder");
  });

  it("refuses an unknown kind of media", async () => {
    const renderer = new Renderer(config());
    const unknown = job();
    unknown.payload.kind = "audio" as MediaJob["payload"]["kind"];

    const result = await renderer.render(unknown);

    expect(result.error).toContain("not supported");
  });

  it("reports a clear reason when a capture has no website", async () => {
    const renderer = new Renderer(config());

    const result = await renderer.render(job({ kind: "capture" }));

    expect(result.error).toContain("did not name a website");
  });
});
