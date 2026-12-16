import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { assertCanManageIntegrations, recordAudit, resolveMembership } from "@mediatic/database";
import {
  CredentialStore,
  DIRECT_PLATFORM_DESCRIPTORS,
  IntegrationRegistry,
  buildAuthorizationUrl,
  createPkcePair,
  exchangeAuthorizationCode,
  hashState,
  oauthDescriptorFor,
  randomState,
  refreshOAuthToken,
} from "@mediatic/integrations";
import type { SupabaseAdminClient } from "@mediatic/database";
import { authenticateIfPresent, requireUser } from "../lib/auth.js";
import { isSiteAdmin, offeredChannels, readAllowlist } from "../lib/site.js";
import { requireWorkspaceId } from "../lib/tenancy.js";
import type { AppConfig } from "@mediatic/config";

const tenantParams = z.object({ tenantId: z.string().uuid() });
const connectInput = z.object({
  provider: z.string().min(2).max(60),
  platform: z.string().min(2).max(60),
  connectionId: z.string().min(2).max(120),
});
const connectionParams = z.object({
  tenantId: z.string().uuid(),
  connectionId: z.string().uuid(),
});
const callbackQuery = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().min(1).optional(),
  error_description: z.string().min(1).optional(),
});

const STATE_TTL_MS = 10 * 60 * 1000;

export function registerIntegrationRoutes(
  app: FastifyInstance,
  config: AppConfig,
  db: SupabaseAdminClient,
): void {
  const registry = new IntegrationRegistry(config);
  const store = new CredentialStore(db, config);

  /**
   * Asks the provider who the token belongs to.
   *
   * The account reference the operator typed stays the call target, but the
   * identity the provider reports is recorded, so an operator can see which
   * account the credential actually belongs to before anything is published.
   */
  async function confirmProviderIdentity(
    connectionId: string,
    tenantId: string,
    provider: string,
  ): Promise<void> {
    const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
      (candidate) => candidate.provider === provider,
    );
    if (!descriptor?.verifyEndpoint) return;

    const entry = registry.byProvider(provider);
    if (!entry) return;

    const resolved = await store.resolve(tenantId, provider, connectionId, {
      allowStatuses: ["connected", "error", "pending"],
    });

    try {
      const result = await entry.adapter.execute(
        descriptor.verifyEndpoint.name,
        {
          tenantId: resolved.tenantId,
          workspaceId: resolved.workspaceId,
          connectionId: resolved.connectionId,
          externalAccountId: resolved.externalAccountId,
          credentials: resolved.credentials,
        },
        {
          customerId: resolved.externalAccountId,
          adAccountId: resolved.externalAccountId,
          phoneNumberId: resolved.externalAccountId,
          pageId: resolved.externalAccountId,
          igUserId: resolved.externalAccountId,
          igBusinessAccountId: resolved.externalAccountId,
        },
      );

      const identity = identityFrom(result);

      await store.markIdentity(connectionId, {
        id: identity.id,
        name: identity.name,
      });

      if (identity.name) await store.markVerified(connectionId, identity.name);
    } catch (cause) {
      await store.markError(
        connectionId,
        cause instanceof Error ? cause.message : "The provider did not confirm the account",
      );
    }
  }

  app.get("/v1/integrations/catalog", async (request) => {
    const user = await authenticateIfPresent(request, config);
    const allowlist = await readAllowlist(db, config);
    const allowed = new Set(allowlist.providers);
    const isAdmin = user ? isSiteAdmin(user.email, config) : false;

    const providers = registry
      .catalog()
      .filter((provider) => isAdmin || allowed.has(provider.provider))
      .filter((provider) => {
        if (isAdmin) return true;
        const channels = offeredChannels(allowlist).filter(
          (channel) => channel.provider === provider.provider,
        );
        return channels.length > 0;
      });

    return {
      providers: user
        ? providers
        : providers.map((provider) => ({
            ...provider,
            missingEnv: [] as string[],
            scopes: [] as string[],
          })),
      tiers: {
        direct: "The platform's own API. Primary path.",
        aggregator: "Unified third-party provider covering several platforms.",
        fallback: "Infrastructure provider used for OAuth custody or proxying.",
      },
    };
  });

  app.get("/v1/tenants/:tenantId/integrations", { preHandler: app.authenticate }, async (request) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);

    await resolveMembership(user.client, tenantId, user.id);

    const { data, error } = await user.client
      .from("integration_connections")
      .select(
        "id, provider, platform, external_account_id, display_name, scopes, status, token_expires_at, last_synced_at, last_error, authorized_account_id, authorized_account_name, created_at",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { connections: data ?? [] };
  });

  app.post("/v1/tenants/:tenantId/integrations", { preHandler: app.authenticate }, async (request, reply) => {
    const user = requireUser(request);
    const { tenantId } = tenantParams.parse(request.params);
    const input = connectInput.parse(request.body);

    const membership = await resolveMembership(user.client, tenantId, user.id);
    assertCanManageIntegrations(membership.role);

    const allowlist = await readAllowlist(db, config);
    const isAdmin = isSiteAdmin(user.email, config);

    if (!isAdmin && !allowlist.providers.includes(input.provider)) {
      reply.status(403).send({
        error: {
          code: "FORBIDDEN",
          message: "That channel is not available yet. Ask the site owner to switch it on.",
        },
      });
      return;
    }

    const entry = registry.byProvider(input.provider);
    if (!entry) {
      reply.status(404).send({
        error: { code: "NOT_FOUND", message: `Unknown provider "${input.provider}"` },
      });
      return;
    }

    if (!entry.adapter.platforms.includes(input.platform as never)) {
      reply.status(422).send({
        error: {
          code: "VALIDATION_FAILED",
          message: `${input.provider} does not serve "${input.platform}".`,
          details: { platforms: [...entry.adapter.platforms] },
        },
      });
      return;
    }

    const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
      (candidate) => candidate.provider === input.provider,
    );

    const oauth = descriptor ? oauthDescriptorFor(descriptor, config) : null;

    if (!descriptor || !oauth) {
      if (input.provider === "nango") {
        reply.status(409).send({
          error: {
            code: "CONFLICT",
            message:
              "Nango connections are created in the Nango portal and referenced by connection id.",
          },
        });
        return;
      }

      const workspaceId = await requireWorkspaceId(db, tenantId);

      const connection = await store.createPendingConnection({
        tenantId,
        workspaceId,
        provider: input.provider,
        platform: input.platform,
        externalAccountId: input.connectionId,
        displayName: input.connectionId,
        metadata: { authStrategy: "api_key" },
      });

      reply.status(202).send({
        provider: input.provider,
        platform: input.platform,
        status: "pending",
        connectionId: connection.id,
        authorizationUrl: null,
        expiresInSeconds: null,
        message: "Provide the provider API key to finish the connection.",
      });
      return;
    }

    if (!entry.adapter.isConfigured(config)) {
      const missing = registry.catalog().find((item) => item.provider === input.provider)?.missingEnv ?? [];
      reply.status(409).send({
        error: {
          code: "CONFIGURATION_ERROR",
          message: `${input.provider} is not configured on this deployment. Set ${missing.join(", ") || "the provider credentials"}.`,
          details: { missingEnv: missing },
        },
      });
      return;
    }

    const state = randomState();
    const pkce = oauth.pkce ? createPkcePair() : null;
    const redirectUri = `${config.oauth.redirectBaseUrl}/v1/integrations/oauth/callback`;
    const workspaceId = await requireWorkspaceId(db, tenantId);

    const connection = await store.createPendingConnection({
      tenantId,
      workspaceId,
      provider: input.provider,
      platform: input.platform,
      externalAccountId: input.connectionId,
      displayName: input.connectionId,
      scopes: oauth.scopes,
      oauthStateHash: hashState(state),
      oauthStateExpiresAt: new Date(Date.now() + STATE_TTL_MS).toISOString(),
      oauthCodeVerifier: pkce?.codeVerifier,
      metadata: { oauthScopes: oauth.scopes },
    });

    const authorizationUrl = buildAuthorizationUrl(descriptor, config, {
      state,
      redirectUri,
      codeChallenge: pkce?.codeChallenge,
    });

    reply.status(202).send({
      provider: input.provider,
      platform: input.platform,
      status: "pending",
      connectionId: connection.id,
      authorizationUrl,
      expiresInSeconds: Math.floor(STATE_TTL_MS / 1000),
      message: "Send the tenant to the authorization URL. The callback stores the encrypted token.",
    });
  });

  /**
   * OAuth callback. The provider redirects the tenant here with a code and the
   * state issued by the start endpoint. The state is single use and expires.
   */
  app.get("/v1/integrations/oauth/callback", async (request, reply) => {
    const query = callbackQuery.parse(request.query);
    const consoleUrl = consoleIntegrationsUrl(config);

    reply.header("Cache-Control", "no-store");
    reply.header("Pragma", "no-cache");

    if (query.error) {
      reply.redirect(`${consoleUrl}?error=${encodeURIComponent(query.error)}`);
      return;
    }

    if (!query.code || !query.state) {
      reply.redirect(`${consoleUrl}?error=missing_code`);
      return;
    }

    
    const connection = await store.findByStateHash(hashState(query.state));

    if (!connection) {
      reply.redirect(`${consoleUrl}?error=unknown_state`);
      return;
    }

    const { stateExpiresAt, codeVerifier } = await store.authorizationState(connection.id);

    if (stateExpiresAt && new Date(stateExpiresAt).getTime() < Date.now()) {
      reply.redirect(`${consoleUrl}?error=state_expired`);
      return;
    }

    const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
      (candidate) => candidate.provider === connection.provider,
    );

    if (!descriptor) {
      reply.redirect(`${consoleUrl}?error=unknown_provider`);
      return;
    }

    try {
      const tokens = await exchangeAuthorizationCode(descriptor, config, {
        code: query.code,
        redirectUri: oauthCallbackUrl(config),
        codeVerifier: codeVerifier ?? undefined,
      });

      await store.storeTokens(connection.id, tokens, tokens.scopes);
      await confirmProviderIdentity(connection.id, connection.tenant_id, connection.provider);

      reply.redirect(`${consoleUrl}?connected=${encodeURIComponent(connection.provider)}`);
    } catch (cause) {
      await store.clearAuthorizationState(connection.id);
      await store.markError(
        connection.id,
        cause instanceof Error ? cause.message : "Authorization failed",
      );
      reply.redirect(`${consoleUrl}?error=token_exchange_failed`);
    }
  });

  /** Exchanges a tenant-supplied token for a connected account. */
  app.post(
    "/v1/tenants/:tenantId/integrations/:connectionId/token",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, connectionId } = connectionParams.parse(request.params);
      const body = z.object({ token: z.string().min(8) }).parse(request.body);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const connection = await store.findByTenantAndId(tenantId, connectionId);

      if (!connection) {
        reply.status(404).send({
          error: { code: "NOT_FOUND", message: "Connection not found" },
        });
        return;
      }

      const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
        (candidate) => candidate.provider === connection.provider,
      );

      if (descriptor?.oauth) {
        reply.status(409).send({
          error: {
            code: "CONFLICT",
            message: `${connection.provider} uses OAuth. Complete the authorization window instead of pasting a token.`,
          },
        });
        return;
      }

      await store.storeTokens(connection.id, { accessToken: body.token });

      reply.status(202).send({
        provider: connection.provider,
        status: "connected",
        message: "Token stored encrypted. Run the connection check to confirm it works.",
      });
    },
  );

  /** Refreshes an access token using the stored refresh token. */
  app.post(
    "/v1/tenants/:tenantId/integrations/:connectionId/refresh",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, connectionId } = connectionParams.parse(request.params);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const connection = await store.findByTenantAndId(tenantId, connectionId);

      if (!connection) {
        reply.status(404).send({
          error: { code: "NOT_FOUND", message: "Connection not found" },
        });
        return;
      }

      const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
        (candidate) => candidate.provider === connection.provider,
      );

      if (!descriptor) {
        reply.status(409).send({
          error: { code: "NOT_IMPLEMENTED", message: `${connection.provider} cannot be refreshed` },
        });
        return;
      }

      const refreshToken = await store.refreshToken(connection.id);
      if (!refreshToken) {
        reply.status(409).send({
          error: {
            code: "CONFLICT",
            message: "No refresh token is stored for this connection. Reconnect the account.",
          },
        });
        return;
      }

      const tokens = await refreshOAuthToken(descriptor, config, refreshToken);
      await store.storeTokens(connection.id, tokens, tokens.scopes);

      reply.status(200).send({ provider: connection.provider, status: "connected", refreshed: true });
    },
  );

  /**
   * Connection check: calls the provider's cheapest read endpoint with the
   * stored token. This is how an operator confirms that newly issued API
   * credentials actually work before going live.
   */
  app.post(
    "/v1/tenants/:tenantId/integrations/:connectionId/verify",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, connectionId } = connectionParams.parse(request.params);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const connection = await store.findByTenantAndId(tenantId, connectionId);

      if (!connection) {
        reply.status(404).send({
          error: { code: "NOT_FOUND", message: "Connection not found" },
        });
        return;
      }

      const entry = registry.byProvider(connection.provider);
      const descriptor = DIRECT_PLATFORM_DESCRIPTORS.find(
        (candidate) => candidate.provider === connection.provider,
      );

      if (!entry || !descriptor) {
        reply.status(409).send({
          error: { code: "NOT_IMPLEMENTED", message: `${connection.provider} has no verification endpoint` },
        });
        return;
      }

      const resolved = await store.resolve(tenantId, connection.provider, connection.id, {
        allowStatuses: ["connected", "error", "pending"],
      });

      try {
        const result = await entry.adapter.execute(
          descriptor.verifyEndpoint?.name ?? "verify",
          {
            tenantId,
            workspaceId: resolved.workspaceId,
            connectionId: resolved.connectionId,
            externalAccountId: resolved.externalAccountId,
            credentials: resolved.credentials,
          },
          {
            customerId: resolved.externalAccountId,
            adAccountId: resolved.externalAccountId,
            phoneNumberId: resolved.externalAccountId,
            pageId: resolved.externalAccountId,
            igUserId: resolved.externalAccountId,
            igBusinessAccountId: resolved.externalAccountId,
          },
        );

        await store.markVerified(connection.id, accountLabelFrom(result, resolved.externalAccountId));

        reply.status(200).send({
          provider: connection.provider,
          status: "connected",
          verified: true,
          account: accountLabelFrom(result, resolved.externalAccountId),
        });
      } catch (cause) {
        await store.markError(
          connection.id,
          cause instanceof Error ? cause.message : "Verification failed",
        );
        reply.status(502).send({
          error: {
            code: "INTEGRATION_ERROR",
            message:
              cause instanceof Error
                ? `The provider rejected the stored credentials: ${cause.message}`
                : "The provider rejected the stored credentials",
          },
        });
      }
    },
  );

  /**
   * Disconnects a provider account.
   *
   * The row that holds the encrypted access token, the encrypted refresh token
   * and the OAuth state is deleted, so the credential stops existing the
   * moment the customer asks for it. What the customer already published to
   * the provider stays with the provider, where they can delete it too.
   */
  app.delete(
    "/v1/tenants/:tenantId/integrations/:connectionId",
    { preHandler: app.authenticate },
    async (request, reply) => {
      const user = requireUser(request);
      const { tenantId, connectionId } = connectionParams.parse(request.params);

      const membership = await resolveMembership(user.client, tenantId, user.id);
      assertCanManageIntegrations(membership.role);

      const connection = await store.findByTenantAndId(tenantId, connectionId);

      if (!connection) {
        reply.status(404).send({
          error: { code: "NOT_FOUND", message: "Connection not found" },
        });
        return;
      }

      await store.removeConnection(connection.id);

      await recordAudit(db, {
        tenantId,
        actorId: user.id,
        actorType: "user",
        action: "integration.disconnected",
        targetType: "integration_connection",
        targetId: connection.id,
        metadata: { provider: connection.provider },
      });

      reply.status(200).send({ provider: connection.provider, disconnected: true });
    },
  );
}

/** The OAuth callback path of this deployment. */
function oauthCallbackUrl(config: AppConfig): string {
  return new URL("/v1/integrations/oauth/callback", config.oauth.redirectBaseUrl).toString();
}

/** The console page the tenant returns to after an authorization. */
function consoleIntegrationsUrl(config: AppConfig): string {
  return new URL("/#/console/integrations", config.http.webBaseUrl).toString();
}


/**
 * Reads the provider's own account identity out of a verification response.
 */
function identityFrom(result: unknown): { id: string | null; name: string | null } {
  const idKeys = ["id", "open_id", "account_id", "customer_id", "page_id", "sub"];
  const nameKeys = ["name", "display_name", "username", "page_name", "organization_name"];

  const search = (value: unknown, depth: number): { id: string | null; name: string | null } => {
    if (!value || typeof value !== "object" || depth > 3) return { id: null, name: null };

    const record = value as Record<string, unknown>;
    let id: string | null = null;
    let name: string | null = null;

    for (const key of idKeys) {
      const candidate = record[key];
      if (typeof candidate === "string" && candidate.length > 0) {
        id = candidate;
        break;
      }
    }

    for (const key of nameKeys) {
      const candidate = record[key];
      if (typeof candidate === "string" && candidate.length > 0) {
        name = candidate;
        break;
      }
    }

    if (id && name) return { id, name };

    for (const nested of Object.values(record)) {
      const found = search(nested, depth + 1);
      if (found.id || found.name) {
        return { id: found.id ?? id, name: found.name ?? name };
      }
    }

    return { id, name };
  };

  return search(result, 0);
}

function accountLabelFrom(result: unknown, fallback: string): string {
  if (result && typeof result === "object") {
    const record = result as Record<string, unknown>;
    for (const key of ["name", "display_name", "username", "id", "open_id"]) {
      const value = record[key];
      if (typeof value === "string" && value.length > 0) return value;
      if (typeof value === "object" && value !== null) {
        const nested = value as Record<string, unknown>;
        for (const nestedKey of ["name", "display_name", "username", "id"]) {
          const nestedValue = nested[nestedKey];
          if (typeof nestedValue === "string" && nestedValue.length > 0) return nestedValue;
        }
      }
    }
  }
  return fallback;
}
