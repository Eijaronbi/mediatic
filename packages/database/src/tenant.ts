import type { SupabaseAdminClient, SupabaseUserClient } from "./client.js";
import { ForbiddenError, NotFoundError } from "@mediatic/shared";

export interface TenantContext {
  tenantId: string;
  workspaceId: string | null;
  userId: string | null;
  role: string | null;
}

/**
 * Resolves the caller's membership in a tenant. Membership is the only
 * source of tenant access; it is checked server-side on every request so a
 * client-supplied tenant id can never widen access.
 */
export async function resolveMembership(
  db: SupabaseUserClient | SupabaseAdminClient,
  tenantId: string,
  userId: string,
): Promise<TenantContext> {
  const { data, error } = await db
    .from("memberships")
    .select("tenant_id, role")
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new ForbiddenError("User is not a member of this tenant");

  return {
    tenantId,
    workspaceId: null,
    userId,
    role: data.role as string,
  };
}

export async function listUserTenants(
  db: SupabaseUserClient | SupabaseAdminClient,
  userId: string,
): Promise<Array<{ id: string; name: string; slug: string; role: string }>> {
  const { data, error } = await db
    .from("memberships")
    .select("tenant_id, role, tenants (id, name, slug)")
    .eq("user_id", userId);

  if (error) throw error;

  return (data ?? []).map((row) => {
    const tenant = row.tenants as unknown as { id: string; name: string; slug: string } | null;
    return {
      id: tenant?.id ?? (row.tenant_id as string),
      name: tenant?.name ?? "",
      slug: tenant?.slug ?? "",
      role: row.role as string,
    };
  });
}

export async function assertWorkspaceBelongsToTenant(
  db: SupabaseUserClient | SupabaseAdminClient,
  tenantId: string,
  workspaceId: string,
): Promise<void> {
  const { data, error } = await db
    .from("workspaces")
    .select("id")
    .eq("id", workspaceId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new NotFoundError("Workspace", workspaceId);
}

export function assertCanManageIntegrations(role: string | null): void {
  const allowed = new Set(["owner", "admin", "marketer"]);
  if (!role || !allowed.has(role)) {
    throw new ForbiddenError("Role is not permitted to manage integrations");
  }
}

export function assertCanApprove(role: string | null): void {
  const allowed = new Set(["owner", "admin", "approver"]);
  if (!role || !allowed.has(role)) {
    throw new ForbiddenError("Role is not permitted to approve");
  }
}
