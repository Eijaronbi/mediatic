import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AppConfig } from "@mediatic/config";
import type { MediaJob, RenderResult } from "./types.js";

interface BrowserLike {
  newPage: () => Promise<PageLike>;
  close: () => Promise<void>;
}

interface PageLike {
  setViewportSize: (size: { width: number; height: number }) => Promise<void>;
  goto: (url: string, options: { waitUntil: string; timeout: number }) => Promise<unknown>;
  title: () => Promise<string>;
  screenshot: (options: { path: string; fullPage: boolean }) => Promise<Buffer>;
}

interface BrowserModule {
  chromium: {
    launch: (options: { args: string[] }) => Promise<BrowserLike>;
  };
}

const DEFAULT_VIEWPORT: { width: number; height: number } = { width: 1920, height: 1080 };

const VIEWPORT: Record<string, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
};

const requireModule = createRequire(import.meta.url);

/**
 * Renders the media a job asks for.
 *
 * The worker owns the rendering, not the API, because rendering needs a
 * browser, a renderer and a filesystem, and those belong in their own
 * process with their own limits.
 */
export class Renderer {
  constructor(private readonly config: AppConfig) {}

  /** Renders one job and returns what the API needs to record it. */
  async render(job: MediaJob): Promise<RenderResult> {
    const kind = job.payload.kind;
    const directory = join(this.config.media.storageDir, job.tenant_id);

    try {
      await mkdir(directory, { recursive: true });
    } catch (cause) {
      return { error: `Could not prepare the media folder: ${describe(cause)}` };
    }

    if (kind === "capture") return this.capture(job, directory);
    if (kind === "image") return this.runRender(job, directory, "image");
    if (kind === "video") return this.runRender(job, directory, "video");
    return { error: `That kind of media (${kind}) is not supported` };
  }

  /** Takes a screenshot of the website the job names. */
  private async capture(job: MediaJob, directory: string): Promise<RenderResult> {
    if (!this.config.media.captureEnabled) {
      return { error: "Website capture is switched off for this deployment" };
    }

    const siteUrl = job.payload.siteUrl;
    if (!siteUrl) return { error: "That job did not name a website to capture" };

    let browserModule: BrowserModule;
    try {
      browserModule = requireModule("playwright-core") as BrowserModule;
    } catch {
      return {
        error:
          "This deployment cannot capture websites because the browser runtime is not installed",
      };
    }

    const viewport = VIEWPORT[job.payload.aspectRatio ?? "16:9"] ?? DEFAULT_VIEWPORT;
    const target = join(directory, `${job.id}.png`);

    let browser: BrowserLike | undefined;
    try {
      browser = await browserModule.chromium.launch({
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const page = await browser.newPage();
      await page.setViewportSize(viewport);
      await page.goto(siteUrl, { waitUntil: "networkidle", timeout: 60_000 });
      const title = await page.title();
      const image = await page.screenshot({ path: target, fullPage: false });
      const details = await stat(target);

      return {
        storagePath: target,
        mimeType: "image/png",
        sizeBytes: details.size,
        width: viewport.width,
        height: viewport.height,
        capture: { url: siteUrl, title, bytes: image.byteLength },
      };
    } catch (cause) {
      return { error: `Could not capture the website: ${describe(cause)}` };
    } finally {
      if (browser) await browser.close().catch(() => undefined);
    }
  }

  /** Runs the configured renderer for an image or a video. */
  private async runRender(
    job: MediaJob,
    directory: string,
    composition: "image" | "video",
  ): Promise<RenderResult> {
    const command = this.config.media.renderCommand;
    if (!command) {
      return {
        error:
          "This deployment has no renderer configured, so images and video cannot be produced yet",
      };
    }

    const projectDir = this.config.media.renderProjectDir;
    if (!projectDir) {
      return { error: "This deployment has no renderer project folder configured" };
    }

    const extension = composition === "video" ? "mp4" : "png";
    const target = join(directory, `${job.id}.${extension}`);
    const briefFile = join(directory, `${job.id}.brief.json`);

    try {
      await writeFile(briefFile, this.briefFor(job, composition), "utf8");
    } catch (cause) {
      return { error: `Could not write the brief for the renderer: ${describe(cause)}` };
    }

    const [program, ...flags] = command.trim().split(/\s+/);
    if (!program) return { error: "The configured renderer command is empty" };

    const args = [...flags, projectDir, composition, target, briefFile];

    const outcome = await this.run(program, args);
    if (outcome.error) return { error: outcome.error };

    try {
      const details = await stat(target);
      return {
        storagePath: target,
        mimeType: composition === "video" ? "video/mp4" : "image/png",
        sizeBytes: details.size,
      };
    } catch (cause) {
      return { error: `The renderer finished but produced no file: ${describe(cause)}` };
    }
  }


  /** The brief the renderer reads. */
  private briefFor(job: MediaJob, composition: "image" | "video"): string {
    return JSON.stringify(
      {
        jobId: job.id,
        kind: composition,
        brief: job.payload.brief,
        title: job.payload.title ?? null,
        format: job.payload.format ?? null,
        aspectRatio: job.payload.aspectRatio ?? null,
        siteUrl: job.payload.siteUrl ?? null,
      },
      null,
      2,
    );
  }

  /** Runs a program with a time limit and reports what happened. */
  private run(
    program: string,
    args: string[],
  ): Promise<{ error?: string; stderr?: string }> {
    return new Promise((resolve) => {
      const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"] });
      let stderr = "";

      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        resolve({ error: `The renderer took longer than ${this.config.media.renderTimeoutMs}ms` });
      }, this.config.media.renderTimeoutMs);

      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (cause) => {
        clearTimeout(timer);
        resolve({ error: `The renderer could not start: ${describe(cause)}` });
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) {
          resolve({});
          return;
        }
        resolve({
          error: `The renderer stopped with code ${code ?? "unknown"}${stderr ? `: ${stderr.trim().slice(0, 800)}` : ""}`,
        });
      });
    });
  }
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  return String(cause);
}
