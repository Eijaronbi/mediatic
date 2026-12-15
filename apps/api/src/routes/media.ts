import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ValidationError, newId } from "@mediatic/shared";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { assertCanManageIntegrations, resolveMembership } from "@mediatic/database";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import { requireServiceToken, requireUser } from "../lib/auth.js";
import { requireWorkspaceId } from "../lib/tenancy.js";

const tenantParams = z.object({ tenantId: z.string().uuid() });
const contentParams = tenantParams.extend({ contentId: z.string().uuid() });
const assetBody = z.object({
  kind: z.enum(["image", "video", "audio", "document"]),
  mimeType: z.string().min(1).max(120),
  storagePath: z.string().min(1).max(600),
  title: z.string().max(200).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  provider: z.string().max(60).optional(),
  model: z.string().max(120).optional(),
  prompt: z.string().max(4000).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationSeconds: z.number().positive().optional(),
});

const renderJobBody = z.object({
  kind: z.enum(["capture", "video", "image"]),
  brief: z.string().min(1).max(8000),
  siteUrl: z.string().url().optional(),
  format: z.string().max(60).optional(),
  aspectRatio: z.string().max(20).optional(),
  title: z.string().max(200).optional(),
});

const completeJobBody = z.object({
  storagePath: z.string().max(600).optional(),
  mimeType: z.string().max(120).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationSeconds: z.number().positive().optional(),
  capture: z.record(z.unknown()).optional(),
  error: z.string().max(2000).optional(),
});

const attachMediaBody = z.object({ mediaAssetId: z.string().uuid() });

const internalJobBody = z.object({
  tenantId: z.string().uuid(),
  kind: z.enum(["capture", "video", "image"]),
  brief: z.string().min(1).max(8000),
  siteUrl: z.string().url().optional(),
  format: z.string().max(60).optional(),
  aspectRatio: z.string().max(20).optional(),
  title: z.string().max(200).optional(),
  requestedByRunId: z.string().uuid().optional(),
});

export function registerMediaRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  app.get("/v1/tenants/:tenantId/content", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("content_items")
      .select(
        "id, title, body, objective, status, platforms, scheduled_at, published_at, metadata, created_at, updated_at",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;
    return { items: data ?? [] };
  });

  app.post(
    "/v1/tenants/:tenantId/content/:contentId/media",
    { preHandler: app.authenticate },
    async (request) => {
      const user = requireUser(request);
      const { tenantId, contentId } = contentParams.parse(request.params);
      const input = attachMediaBody.parse(request.body);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const { data: content, error: contentError } = await user.client
        .from("content_items")
        .select("id, metadata")
        .eq("id", contentId)
        .eq("tenant_id", tenantId)
        .maybeSingle();

      if (contentError) throw contentError;
      if (!content) throw new ValidationError("That piece of content does not exist");

      const metadata = (content.metadata ?? {}) as Record<string, unknown>;
      const existing = Array.isArray(metadata.media_asset_ids)
        ? (metadata.media_asset_ids as string[])
        : [];
      const merged = Array.from(new Set([...existing, input.mediaAssetId]));

      const { data, error } = await user.client
        .from("content_items")
        .update({ metadata: { ...metadata, media_asset_ids: merged } })
        .select("id, metadata")
        .eq("id", contentId)
        .single();

      if (error) throw error;
      return { item: data };
    },
  );

  app.get("/v1/tenants/:tenantId/media/assets", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("media_assets")
      .select(
        "id, storage_path, mime_type, size_bytes, provider, model, prompt, width, height, duration_seconds, created_at",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) throw error;
    return { assets: data ?? [] };
  });

  app.post("/v1/tenants/:tenantId/media/assets", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);
    const input = assetBody.parse(request.body);

    const membership = await resolveMembership(user.client, tenantId, user.id);
    assertCanManageIntegrations(membership.role);

    const workspaceId = await requireWorkspaceId(db, tenantId);
    const assetId = newId();

    const { data, error } = await db
      .from("media_assets")
      .insert({
        id: assetId,
        tenant_id: tenantId,
        workspace_id: workspaceId,
        storage_path: input.storagePath,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes ?? null,
        provider: input.provider ?? "mediatic",
        model: input.model ?? null,
        prompt: input.prompt ?? null,
        width: input.width ?? null,
        height: input.height ?? null,
        duration_seconds: input.durationSeconds ?? null,
      })
      .select()
      .single();

    if (error) throw error;
    reply.status(201).send({ asset: data });
  });

  app.post("/v1/tenants/:tenantId/media/uploads", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    const membership = await resolveMembership(user.client, tenantId, user.id);
    assertCanManageIntegrations(membership.role);

    const file = await request.file();
    if (!file) throw new ValidationError("Choose a file to upload");

    const workspaceId = await requireWorkspaceId(db, tenantId);
    const safeName = basename(file.filename || "upload").replace(/[^a-zA-Z0-9._-]/g, "-");
    const target = join(config.media.storageDir, tenantId, `${newId()}-${safeName}`);

    await mkdir(join(config.media.storageDir, tenantId), { recursive: true });
    const buffer = await file.toBuffer();
    await writeFile(target, buffer);

    const { data, error } = await db
      .from("media_assets")
      .insert({
        id: newId(),
        tenant_id: tenantId,
        workspace_id: workspaceId,
        storage_path: target,
        mime_type: file.mimetype || "application/octet-stream",
        size_bytes: buffer.byteLength,
        provider: "customer",
        model: null,
        prompt: null,
      })
      .select()
      .single();

    if (error) throw error;
    reply.status(201).send({ asset: data });
  });

  app.post(
    "/v1/tenants/:tenantId/media/render-jobs",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId } = tenantParams.parse(request.params);
      const input = renderJobBody.parse(request.body);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const workspaceId = await requireWorkspaceId(db, tenantId);
      const jobId = newId();

      const { data, error } = await db
        .from("background_jobs")
        .insert({
          id: jobId,
          tenant_id: tenantId,
          workspace_id: workspaceId,
          queue: "media-generation",
          kind: `media_${input.kind}`,
          status: "queued",
          payload: {
            kind: input.kind,
            brief: input.brief,
            siteUrl: input.siteUrl ?? null,
            format: input.format ?? null,
            aspectRatio: input.aspectRatio ?? null,
            title: input.title ?? null,
          },
        })
        .select()
        .single();

      if (error) throw error;
      reply.status(201).send({ job: data });
    },
  );

  app.get(
    "/v1/tenants/:tenantId/media/render-jobs",
    { preHandler: app.authenticate },
    async (request) => {
      const user = requireUser(request);
      const { tenantId } = tenantParams.parse(request.params);

      await resolveMembership(user.client, tenantId, user.id);

      const { data, error } = await user.client
        .from("background_jobs")
        .select("id, kind, status, attempts, payload, result, last_error, created_at, updated_at")
        .eq("tenant_id", tenantId)
        .eq("queue", "media-generation")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      return { jobs: data ?? [] };
    },
  );

  app.post("/v1/internal/media/render-jobs", async (request, reply) => {
    requireServiceToken(request, config);
    const input = internalJobBody.parse(request.body);

    const { data: workspace } = await db
      .from("workspaces")
      .select("id")
      .eq("tenant_id", input.tenantId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const jobId = newId();
    const { data, error } = await db
      .from("background_jobs")
      .insert({
        id: jobId,
        tenant_id: input.tenantId,
        workspace_id: workspace?.id ?? null,
        queue: "media-generation",
        kind: `media_${input.kind}`,
        status: "queued",
        payload: {
          kind: input.kind,
          brief: input.brief,
          siteUrl: input.siteUrl ?? null,
          format: input.format ?? null,
          aspectRatio: input.aspectRatio ?? null,
          title: input.title ?? null,
          requestedByRunId: input.requestedByRunId ?? null,
        },
      })
      .select()
      .single();

    if (error) throw error;
    reply.status(201).send({ job: data });
  });

  app.get("/v1/internal/media/render-jobs/:jobId", async (request) => {
    requireServiceToken(request, config);
    const { jobId } = z.object({ jobId: z.string().uuid() }).parse(request.params);

    const { data, error } = await db
      .from("background_jobs")
      .select("id, tenant_id, status, kind, payload, result, last_error, attempts, created_at, updated_at")
      .eq("id", jobId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new ValidationError("That job does not exist");
    return { job: data };
  });

  app.get("/v1/internal/media/render-jobs/queued", async (request) => {
    requireServiceToken(request, config);

    const { data: candidates, error } = await db
      .from("background_jobs")
      .select("id, tenant_id, workspace_id, status, attempts, payload, created_at")
      .eq("queue", "media-generation")
      .eq("status", "queued")
      .order("created_at", { ascending: true })
      .limit(5);

    if (error) throw error;
    if (!candidates || candidates.length === 0) return { jobs: [] };

    const claimed: Array<Record<string, unknown>> = [];

    for (const candidate of candidates) {
      const attempts = Number(candidate.attempts ?? 0);
      if (attempts >= 5) continue;

      const { data: updated, error: claimError } = await db
        .from("background_jobs")
        .update({
          status: "running",
          attempts: attempts + 1,
          locked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select("id, tenant_id, workspace_id, kind, attempts, payload, created_at")
        .eq("id", candidate.id)
        .eq("status", "queued")
        .maybeSingle();

      if (claimError) throw claimError;
      if (updated) claimed.push(updated as unknown as Record<string, unknown>);
    }

    return { jobs: claimed };
  });

  app.post("/v1/internal/media/render-jobs/:jobId/complete", async (request) => {
    requireServiceToken(request, config);
      const { jobId } = z.object({ jobId: z.string().uuid() }).parse(request.params);
      const input = completeJobBody.parse(request.body);

      const { data: job, error: jobError } = await db
        .from("background_jobs")
        .select("id, tenant_id, workspace_id, payload, status")
        .eq("id", jobId)
        .maybeSingle();

      if (jobError) throw jobError;
      if (!job) throw new ValidationError("That job does not exist");

      const failed = Boolean(input.error);
      const payload = (job.payload ?? {}) as { kind?: string; title?: string; brief?: string };

      let asset: Record<string, unknown> | null = null;

      if (!failed && input.storagePath && input.mimeType) {
        const assetId = newId();
        const { data: created, error: assetError } = await db
          .from("media_assets")
          .insert({
            id: assetId,
            tenant_id: job.tenant_id as string,
            workspace_id: job.workspace_id as string | null,
            storage_path: input.storagePath,
            mime_type: input.mimeType,
            size_bytes: input.sizeBytes ?? null,
            provider: "mediatic-media-worker",
            model: payload.kind ?? null,
            prompt: payload.brief ?? null,
            width: input.width ?? null,
            height: input.height ?? null,
            duration_seconds: input.durationSeconds ?? null,
          })
          .select()
          .single();

        if (assetError) throw assetError;
        asset = created as unknown as Record<string, unknown>;
        await attachAssetToContent(db, job.tenant_id as string, jobId, assetId);
      }

      const { data: updated, error: updateError } = await db
        .from("background_jobs")
        .update({
          status: failed ? "failed" : "succeeded",
          result: {
            asset,
            capture: input.capture ?? null,
            fingerprint: createHash("sha256")
              .update(`${jobId}:${input.storagePath ?? "none"}`)
              .digest("hex")
              .slice(0, 16),
          },
          last_error: input.error ?? null,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (updateError) throw updateError;
      return { job: updated, asset };
  });
}

/**
 * Puts a finished asset on the content that asked for it.
 *
 * A render job is linked to the content item when it is queued, so the asset
 * lands on the right piece of content without anyone matching them up by hand.
 */
async function attachAssetToContent(
  db: SupabaseAdminClient,
  tenantId: string,
  jobId: string,
  assetId: string,
): Promise<void> {
  const { data: items, error } = await db
    .from("content_items")
    .select("id, metadata")
    .eq("tenant_id", tenantId)
    .contains("metadata", { media_render_job_ids: [jobId] });

  if (error) throw error;

  for (const item of items ?? []) {
    const metadata = (item.metadata ?? {}) as Record<string, unknown>;
    const existing = Array.isArray(metadata.media_asset_ids)
      ? (metadata.media_asset_ids as string[])
      : [];
    const merged = Array.from(new Set([...existing, assetId]));

    const { error: updateError } = await db
      .from("content_items")
      .update({ metadata: { ...metadata, media_asset_ids: merged } })
      .eq("id", item.id);

    if (updateError) throw updateError;
  }
}
