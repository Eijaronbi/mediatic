import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ForbiddenError, ValidationError } from "@mediatic/shared";
import type { SupabaseAdminClient } from "@mediatic/database";
import type { AppConfig } from "@mediatic/config";
import { requireUser } from "../lib/auth.js";
import {
  CHANNEL_CATALOGUE,
  isSiteAdmin,
  normaliseAllowlist,
  offeredChannels,
  readAllowlist,
  readSiteContent,
  writeAllowlist,
  writeSiteContent,
} from "../lib/site.js";

const contentBody = z.object({
  content: z.record(z.string().max(4000)),
});

const allowlistBody = z.object({
  providers: z.array(z.string().max(60)).max(40),
  channels: z.array(z.string().max(60)).max(40),
});

export function registerSiteRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  function assertAdmin(request: Parameters<typeof requireUser>[0]): string {
    const user = requireUser(request);
    if (!isSiteAdmin(user.email, config)) {
      throw new ForbiddenError("This account may not change the site");
    }
    return user.id;
  }

  app.get("/v1/site/content", async () => {
    const content = await readSiteContent(db);
    return { content };
  });

  app.put("/v1/site/content", { preHandler: app.authenticate }, async (request) => {
    const adminId = assertAdmin(request);
    const input = contentBody.parse(request.body);

    await writeSiteContent(db, input.content, adminId);
    const content = await readSiteContent(db);
    return { content };
  });

  app.get("/v1/site/channels", async () => {
    const allowlist = await readAllowlist(db, config);
    return { channels: offeredChannels(allowlist) };
  });

  app.get("/v1/site/connectors", { preHandler: app.authenticate }, async (request) => {
    assertAdmin(request);
    const allowlist = await readAllowlist(db, config);

    return {
      enabled: allowlist,
      channels: CHANNEL_CATALOGUE.map((channel) => ({
        ...channel,
        enabled: allowlist.channels.includes(channel.id),
        providerEnabled: allowlist.providers.includes(channel.provider),
      })),
    };
  });

  app.put("/v1/site/connectors", { preHandler: app.authenticate }, async (request) => {
    const adminId = assertAdmin(request);
    const input = allowlistBody.parse(request.body);
    const current = await readAllowlist(db, config);
    const next = normaliseAllowlist(input, current);

    if (next.channels.length === 0) {
      throw new ValidationError("Keep at least one channel switched on");
    }

    await writeAllowlist(db, next, adminId);
    return { enabled: next, channels: offeredChannels(next) };
  });
}
