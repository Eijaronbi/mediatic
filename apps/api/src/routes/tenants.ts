import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ValidationError } from "@mediatic/shared";
import { createTenantSchema } from "@mediatic/shared";
import { listUserTenants, resolveMembership } from "@mediatic/database";
import { newId, slugify } from "@mediatic/shared";
import { requireUser } from "../lib/auth.js";
import { isSiteAdmin } from "../lib/site.js";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";

export function registerTenantRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  const tenantParams = z.object({ tenantId: z.string().uuid() });

  app.get("/v1/me", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const tenants = await listUserTenants(user.client, user.id);
    return {
      user: { id: user.id, email: user.email },
      tenants,
      isSiteAdmin: isSiteAdmin(user.email, config),
    };
  });

  app.post("/v1/tenants", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const input = createTenantSchema.parse(request.body);

    const tenantId = newId();
    const slug = slugify(input.slug || input.name);

    const { data, error } = await db
      .from("tenants")
      .insert({ id: tenantId, name: input.name, slug })
      .select("id, name, slug, status, plan, created_at")
      .single();

    if (error) {
      throw new ValidationError(`Could not create tenant: ${error.message}`);
    }

    const { error: membershipError } = await db.from("memberships").insert({
      tenant_id: tenantId,
      user_id: user.id,
      role: "owner",
    });

    if (membershipError) {
      throw new ValidationError(`Could not create membership: ${membershipError.message}`);
    }

    const workspaceId = newId();
    await db.from("workspaces").insert({
      id: workspaceId,
      tenant_id: tenantId,
      name: "Default workspace",
    });

    reply.status(201).send({ tenant: data, workspaceId });
  });

  app.get("/v1/tenants/:tenantId", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("tenants")
      .select("id, name, slug, status, plan, created_at")
      .eq("id", tenantId)
      .single();

    if (error) throw error;
    return { tenant: data };
  });

  app.get("/v1/tenants/:tenantId/workspaces", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("workspaces")
      .select("id, name, timezone, default_currency, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return { workspaces: data ?? [] };
  });
}
