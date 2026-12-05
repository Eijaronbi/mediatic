import type { SupabaseAdminClient } from "./client.js";

export interface AuditEntry {
  tenantId: string | null;
  actorId: string | null;
  actorType: "user" | "agent" | "system" | "webhook";
  action: string;
  targetType: string;
  targetId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Append-only audit trail. Writes never throw into the request path: an
 * audit failure must not take down the business operation it describes.
 */
export async function recordAudit(
  db: SupabaseAdminClient,
  entry: AuditEntry,
): Promise<void> {
  const { error } = await db.from("audit_log").insert({
    tenant_id: entry.tenantId,
    actor_id: entry.actorId,
    actor_type: entry.actorType,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId ?? null,
    request_id: entry.requestId ?? null,
    metadata: entry.metadata ?? {},
  });

  if (error) {
    console.error("audit write failed", { error: error.message, action: entry.action });
  }
}
