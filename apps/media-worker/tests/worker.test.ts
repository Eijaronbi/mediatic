import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "@mediatic/config";
import { MediaWorker } from "../src/worker.js";

function config(): AppConfig {
  return {
    http: { apiBaseUrl: "http://api.test" },
    media: {
      serviceToken: "secret",
      storageDir: "/tmp/mediatic-media-test",
      renderCommand: "",
      renderProjectDir: "",
      renderTimeoutMs: 5_000,
      workerPollIntervalMs: 50,
      captureEnabled: true,
      maxUploadBytes: 1_000,
    },
  } as unknown as AppConfig;
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("media worker", () => {
  it("claims a job and reports the outcome back to the API", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init });

      if (String(url).endsWith("/queued")) {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: "job-1",
                tenant_id: "tenant-1",
                workspace_id: null,
                kind: "media_image",
                attempts: 1,
                payload: { kind: "image", brief: "A calm product shot" },
                created_at: new Date().toISOString(),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const finished: Array<{ jobId: string; error?: string }> = [];
    const worker = new MediaWorker(config(), {
      onFinished: (jobId, result) => finished.push({ jobId, error: result.error }),
    });

    await worker.tick();

    const claim = calls.find((call) => call.url.endsWith("/queued"));
    const report = calls.find((call) => call.url.includes("/complete"));

    expect(claim?.url).toBe("http://api.test/v1/internal/media/render-jobs/queued");
    expect((claim?.init?.headers as Record<string, string>).authorization).toBe("Bearer secret");
    expect(report?.init?.method).toBe("POST");
    expect(finished[0]?.jobId).toBe("job-1");
    expect(finished[0]?.error).toContain("no renderer configured");
  });

  it("does nothing when the queue is empty", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ jobs: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ) as typeof fetch;

    const finished: string[] = [];
    const worker = new MediaWorker(config(), {
      onFinished: (jobId) => finished.push(jobId),
    });

    await worker.tick();

    expect(finished).toHaveLength(0);
  });
});
