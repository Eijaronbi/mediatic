import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { AgentRunner } from "./runner.js";

export interface AgentWorkerOptions {
  config: AppConfig;
  db: SupabaseAdminClient;
  runner?: AgentRunner;
}

/** A run that has been running for longer than this is considered abandoned. */
const STALE_RUN_MS = 30 * 60 * 1000;

/**
 * Executes queued agent runs.
 *
 * The queue is the `agent_runs` table itself: a run is claimed with a
 * compare-and-swap update, so two workers can never take the same run. There
 * is no broker to run, no extra infrastructure to secure, and the run row is
 * the single record of what happened.
 */
export class AgentWorker {
  private readonly config: AppConfig;
  private readonly db: SupabaseAdminClient;
  private readonly runner: AgentRunner;
  private stopped = true;
  private ticking = false;
  private wake: (() => void) | null = null;

  constructor(options: AgentWorkerOptions) {
    this.config = options.config;
    this.db = options.db;
    this.runner = options.runner ?? new AgentRunner({ config: options.config, db: options.db });
  }

  /** Runs until the worker is stopped. */
  async start(): Promise<void> {
    this.stopped = false;

    while (!this.stopped) {
      await this.tick();
      if (this.stopped) break;
      await this.sleep();
    }
  }

  /** Stops the loop. The current tick finishes first. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.wake?.();
  }

  /** Wakes the loop so a run that was just queued is picked up at once. */
  notify(): void {
    this.wake?.();
  }

  /**
   * Claims and runs queued runs once.
   *
   * The number of runs claimed is returned, which is what a test asserts on.
   */
  async tick(): Promise<number> {
    if (this.ticking) return 0;
    this.ticking = true;

    try {
      await this.reapStaleRuns();

      const candidates = await this.queuedRunIds();
      let claimed = 0;

      for (const runId of candidates) {
        const didClaim = await this.claim(runId);
        if (!didClaim) continue;

        claimed += 1;

        try {
          await this.runner.run(runId);
        } catch (error) {
          console.error("agent run failed", { runId, error });
        }
      }

      return claimed;
    } finally {
      this.ticking = false;
    }
  }

  /** Takes ownership of a queued run, if nobody else has taken it. */
  private async claim(runId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from("agent_runs")
      .update({ status: "running", started_at: new Date().toISOString() })
      .eq("id", runId)
      .eq("status", "queued")
      .select("id")
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  /** The runs waiting to be executed, oldest first. */
  private async queuedRunIds(): Promise<string[]> {
    const { data, error } = await this.db
      .from("agent_runs")
      .select("id")
      .eq("status", "queued")
      .order("created_at", { ascending: true })
      .limit(this.config.worker.batchSize);

    if (error) throw error;
    return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
  }

  /** Fails runs whose worker died before it could finish them. */
  private async reapStaleRuns(): Promise<void> {
    const cutoff = new Date(Date.now() - STALE_RUN_MS).toISOString();

    const { error } = await this.db
      .from("agent_runs")
      .update({
        status: "failed",
        error_code: "WORKER_TIMEOUT",
        error_message: "The run did not finish in time",
        finished_at: new Date().toISOString(),
      })
      .eq("status", "running")
      .lt("started_at", cutoff);

    if (error) {
      console.error("failed to reap stale agent runs", { error: error.message });
    }
  }

  private sleep(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.wake = null;
        resolve();
      }, this.config.worker.pollIntervalMs);

      this.wake = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
    });
  }
}
