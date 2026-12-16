import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { newId } from "@mediatic/shared";
import { recordAudit } from "@mediatic/database";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import { requireUser } from "../lib/auth.js";
import { sendEmail } from "../lib/email.js";
import { isSiteAdmin } from "../lib/site.js";

const submissionSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  scope: z.enum(["account", "meta_data", "all"]).default("all"),
  details: z.string().trim().max(2000).optional(),
  website: z.string().trim().max(200).optional(),
});

const updateSchema = z.object({
  status: z.enum(["received", "in_progress", "completed", "declined"]),
  notes: z.string().trim().max(2000).optional(),
});

const requestParams = z.object({ requestId: z.string().uuid() });

export function registerDeletionRequestRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  /**
   * A person asks for their information to be deleted.
   *
   * The request is open to anyone, signed in or not, because a person who
   * wants their account removed should not have to keep an account to ask.
   * The address is checked against the accounts we hold so the site owner can
   * find what to remove.
   */
  app.post("/v1/deletion-requests", async (request, reply) => {
    const input = submissionSchema.parse(request.body ?? {});

    if (input.website) {
      reply.status(202).send({
        received: true,
        requestId: null,
        message: "We received your request.",
      });
      return;
    }

    const { data: account, error: accountError } = await db
      .from("profiles")
      .select("id")
      .eq("email", input.email)
      .maybeSingle();

    if (accountError) throw accountError;

    const requesterUserId = (account?.id as string | undefined) ?? null;
    const requestId = newId();

    const { data, error } = await db
      .from("data_deletion_requests")
      .insert({
        id: requestId,
        requester_email: input.email,
        requester_user_id: requesterUserId,
        scope: input.scope,
        details: input.details ?? null,
        status: "received",
      })
      .select("id, created_at")
      .single();

    if (error) throw error;

    await recordAudit(db, {
      tenantId: null,
      actorId: requesterUserId,
      actorType: "user",
      action: "deletion_request.received",
      targetType: "data_deletion_request",
      targetId: (data?.id as string | undefined) ?? null,
      metadata: { scope: input.scope },
    });

    await sendEmail(config, {
      subject: `Mediatic deletion request from ${input.email}`,
      text: [
        "A deletion request was received on the public data deletion page.",
        "",
        `Email: ${input.email}`,
        `Scope: ${input.scope}`,
        `Reference: ${(data?.id as string | undefined) ?? "unknown"}`,
        input.details ? `Details: ${input.details}` : "Details: none given",
        "",
        "The request is in the site owner tools under deletion requests.",
      ].join("\n"),
    });

    reply.status(202).send({
      received: true,
      requestId: (data?.id as string | undefined) ?? null,
      receivedAt: (data?.created_at as string | undefined) ?? new Date().toISOString(),
      message: "We received your request.",
    });
  });

  /**
   * Reads the state of a request.
   *
   * The reference number and the email address on the request are both
   * required, so this cannot be used to look at somebody else's request. It
   * exists because this deployment does not send email, and a person who made
   * a request still needs a way to see what happened to it.
   */
  app.get("/v1/deletion-requests/status", async (request, reply) => {
    const query = z
      .object({
        email: z.string().trim().toLowerCase().email().max(320),
        requestId: z.string().uuid(),
      })
      .parse(request.query ?? {});

    const { data, error } = await db
      .from("data_deletion_requests")
      .select("id, status, created_at, updated_at")
      .eq("id", query.requestId)
      .eq("requester_email", query.email)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      reply.status(404).send({
        error: { code: "NOT_FOUND", message: "No request matches those details" },
      });
      return;
    }

    reply.status(200).send({
      status: data.status as string,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    });
  });

  /** The site owner sees every request that has not been closed. */
  app.get("/v1/deletion-requests", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    if (!isSiteAdmin(user.email, config)) {
      return { requests: [] };
    }

    const { data, error } = await db
      .from("data_deletion_requests")
      .select("id, requester_email, scope, details, status, notes, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) throw error;

    return { requests: data ?? [] };
  });

  /** The site owner records what happened to a request. */
  app.patch("/v1/deletion-requests/:requestId", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    if (!isSiteAdmin(user.email, config)) {
      return { updated: false };
    }

    const { requestId } = requestParams.parse(request.params);
    const input = updateSchema.parse(request.body ?? {});

    const { data, error } = await db
      .from("data_deletion_requests")
      .update({
        status: input.status,
        notes: input.notes ?? null,
        handled_by: user.id,
        handled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId)
      .select("id, status")
      .single();

    if (error) throw error;

    await recordAudit(db, {
      tenantId: null,
      actorId: user.id,
      actorType: "user",
      action: "deletion_request.updated",
      targetType: "data_deletion_request",
      targetId: requestId,
      metadata: { status: input.status },
    });

    return { updated: true, request: data };
  });
}
