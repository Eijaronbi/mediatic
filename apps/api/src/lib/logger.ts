/**
 * A very small logger for the processes that run outside Fastify.
 *
 * The API server logs through Fastify's logger. The worker has no request
 * cycle, so it writes to the error stream, which every container runtime
 * collects, and keeps the same shape: a message and an optional detail.
 */
export const logger = {
  info(message: string, detail?: Record<string, unknown>): void {
    console.error(`[mediatic] ${message}`, detail ?? {});
  },
  error(message: string, detail?: Record<string, unknown>): void {
    console.error(`[mediatic] ${message}`, detail ?? {});
  },
};
