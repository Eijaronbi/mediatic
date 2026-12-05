import { Pool, type PoolClient, type QueryResultRow } from "pg";
import type { AppConfig } from "@mediatic/config";

/**
 * Direct PostgreSQL access.
 *
 * Supabase is the primary data platform and is reached through the REST /
 * PostgREST clients, which carry the caller's JWT so row-level security
 * applies. Some deployments — the local Docker Compose stack, or a
 * self-hosted Postgres behind the API — have no PostgREST endpoint. For those,
 * `SUPABASE_DB_URL` points at the database directly and this client is used
 * for administrative work: health probes, migrations and service-role reads.
 *
 * Service-role reads through this client bypass row-level security, exactly
 * like the Supabase service-role key does. Tenant-scoped user reads must
 * keep going through the Supabase clients so RLS still applies.
 */
export interface PostgresPool {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  withClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
  ping(): Promise<void>;
  end(): Promise<void>;
}

export function createPostgresPool(connectionString: string): PostgresPool {
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const wrapped: PostgresPool = {
    async query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      values: readonly unknown[] = [],
    ) {
      const result = await pool.query<T>(text, values as unknown[]);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    async withClient<T>(fn: (client: PoolClient) => Promise<T>) {
      const client = await pool.connect();
      try {
        return await fn(client);
      } finally {
        client.release();
      }
    },
    async ping() {
      await pool.query("select 1");
    },
    async end() {
      await pool.end();
    },
  };

  return wrapped;
}

export function postgresFromConfig(config: AppConfig): PostgresPool | undefined {
  if (!config.supabase.dbUrl) return undefined;
  return createPostgresPool(config.supabase.dbUrl);
}
