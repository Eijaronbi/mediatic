import type { AppConfig } from "@mediatic/config";
import type { MediaJob, RenderResult } from "./types.js";
import { Renderer } from "./renderer.js";

export interface MediaWorkerOptions {
  /** Called after every claimed job, so a test can observe the loop. */
  onFinished?: (jobId: string, result: RenderResult) => void;
}

/**
 * Runs the media queue.
 *
 * The worker claims one job at a time from the API, renders it and reports
 * the outcome back. One job at a time keeps a small deployment predictable:
 * a video render needs memory and a browser, and two of them at once is what
 * makes a worker fall over.
 */
export class MediaWorker {
  private readonly renderer: Renderer;
  private running = false;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly config: AppConfig,
    private readonly options: MediaWorkerOptions = {},
  ) {
    this.renderer = new Renderer(config);
  }

  /** Starts the loop. Calling it twice does nothing. */
  start(): void {
    if (this.running) return;
    this.running = true;
    void this.tick();
  }

  /** Stops the loop and waits for the current job to finish. */
  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Runs one pass: claim a job, render it, report it, schedule the next. */
  async tick(): Promise<void> {
    try {
      const job = await this.claim();
      if (job) {
        const result = await this.renderer.render(job);
        await this.report(job.id, result);
        this.options.onFinished?.(job.id, result);
      }
    } catch (cause) {
      process.stderr.write(`media worker: ${describe(cause)}\n`);
    }

    if (!this.running) return;
    this.timer = setTimeout(() => void this.tick(), this.config.media.workerPollIntervalMs);
  }

  /** Claims the next queued job, if there is one. */
  private async claim(): Promise<MediaJob | null> {
    const response = await fetch(`${this.apiBaseUrl()}/v1/internal/media/render-jobs/queued`, {
      headers: this.authHeaders(),
    });

    if (!response.ok) {
      throw new Error(`The API refused the job queue with status ${response.status}`);
    }

    const body = (await response.json()) as { jobs?: MediaJob[] };
    const job = body.jobs?.[0];
    return job ?? null;
  }

  /** Reports a finished render back to the API. */
  private async report(jobId: string, result: RenderResult): Promise<void> {
    const response = await fetch(
      `${this.apiBaseUrl()}/v1/internal/media/render-jobs/${jobId}/complete`,
      {
        method: "POST",
        headers: { ...this.authHeaders(), "content-type": "application/json" },
        body: JSON.stringify(result),
      },
    );

    if (!response.ok) {
      throw new Error(`The API refused the render report with status ${response.status}`);
    }
  }

  private apiBaseUrl(): string {
    return this.config.http.apiBaseUrl.replace(/\/+$/, "");
  }

  private authHeaders(): Record<string, string> {
    return { authorization: `Bearer ${this.config.media.serviceToken}` };
  }
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  return String(cause);
}
