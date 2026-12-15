import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "@mediatic/config";
import { MediaWorker } from "./worker.js";

/**
 * Builds the media worker service.
 *
 * The service exposes a health endpoint and runs the render loop inside the
 * same process, so a deployment needs one container rather than two.
 */
export function buildMediaWorker(config: AppConfig): FastifyInstance {
  const app = Fastify({ logger: false });
  const worker = new MediaWorker(config);

  app.get("/health", async () => ({
    status: "ok",
    service: "mediatic-media-worker",
    renderer: config.media.renderCommand ? "configured" : "not-configured",
    capture: config.media.captureEnabled ? "enabled" : "disabled",
    storage: config.media.storageDir,
  }));

  app.addHook("onReady", async () => {
    worker.start();
  });

  app.addHook("onClose", async () => {
    worker.stop();
  });

  return app;
}
