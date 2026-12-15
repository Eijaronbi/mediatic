import type { SupabaseAdminClient } from "@mediatic/database";
import { ValidationError } from "@mediatic/shared";

/**
 * Finds the workspace a tenant works in.
 *
 * A tenant has one workspace in practice, and the oldest one is the one the
 * platform has always used. Every route that needs it asks here, so the rule
 * is written down once.
 */
export async function resolveWorkspaceId(
  db: SupabaseAdminClient,
  tenantId: string,
): Promise<string | null> {
  const { data, error } = await db
    .from("workspaces")
    .select("id")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return (data?.id as string | undefined) ?? null;
}

/**
 * Finds the workspace a tenant works in, and fails when there is none.
 */
export async function requireWorkspaceId(
  db: SupabaseAdminClient,
  tenantId: string,
): Promise<string> {
  const workspaceId = await resolveWorkspaceId(db, tenantId);
  if (!workspaceId) throw new ValidationError("This business has no workspace yet");
  return workspaceId;
}
