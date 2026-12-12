import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { AgentRunner, AgentWorker } from "@mediatic/agents";

export interface AgentRuntime {
  /** Executes one run from beginning to end. */
  runner: AgentRunner;
  /** The worker that picks queued runs up. Null when the worker is disabled. */
  worker: AgentWorker | null;
}

/**
 * Builds the pieces that execute agent runs.
 *
 * The runner and the worker are created once and shared, so a run queued by
 * the API and a run woken by an approval take the same path.
 */
export function createAgentRuntime(config: AppConfig, db: SupabaseAdminClient): AgentRuntime {
  const runner = new AgentRunner({ config, db });
  const worker = config.worker.enabled ? new AgentWorker({ config, db, runner }) : null;

  return { runner, worker };
}
