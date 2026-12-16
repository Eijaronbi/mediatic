import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";
import { NotFoundError } from "@mediatic/shared";
import { SecretBox } from "./secretBox.js";
import type { ProviderCredentials } from "./types.js";
import type { OAuthTokenSet } from "./oauth.js";

export interface ConnectionRow {
  id: string;
  tenant_id: string;
  workspace_id: string;
  provider: string;
  platform: string;
  external_account_id: string;
  scopes: string[] | null;
  status: string;
  token_ciphertext: string | null;
  token_iv: string | null;
  token_auth_tag: string | null;
  token_expires_at: string | null;
  metadata: Record<string, unknown> | null;
}

export interface ResolvedConnection {
  connectionId: string;
  tenantId: string;
  workspaceId: string;
  provider: string;
  platform: string;
  externalAccountId: string;
  scopes: string[];
  expiresAt: string | null;
  metadata: Record<string, unknown>;
  credentials: ProviderCredentials;
}

export interface PendingConnectionInput {
  tenantId: string;
  workspaceId: string;
  provider: string;
  platform: string;
  externalAccountId: string;
  displayName?: string;
  scopes?: string[];
  metadata?: Record<string, unknown>;
  oauthStateHash?: string;
  oauthStateExpiresAt?: string;
  oauthCodeVerifier?: string;
}

/**
 * Resolves tenant-bound credentials for a provider. The service-role client
 * is used on purpose: the caller's own RLS scope cannot read token columns,
 * and credential resolution always re-verifies tenant ownership in code.
 */
export class CredentialStore {
  private readonly db: SupabaseAdminClient;
  private readonly config: AppConfig;
  private readonly secretBox: SecretBox | null;

  constructor(db: SupabaseAdminClient, config: AppConfig) {
    this.db = db;
    this.config = config;
    this.secretBox = config.encryption.key ? new SecretBox(config.encryption.key) : null;
  }

  async listConnections(tenantId: string): Promise<ConnectionRow[]> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_expires_at, metadata",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data ?? []) as ConnectionRow[];
  }

  /**
   * Creates or reuses the pending connection for a provider.
   *
   * The row is the anchor for the OAuth round trip: the state hash and the
   * encrypted PKCE verifier live on it until the callback completes.
   *
   * A live connection is never downgraded. When the row already exists only
   * the pending OAuth state is replaced, so an abandoned authorization attempt
   * cannot break a connection that is already working.
   */
  async createPendingConnection(input: PendingConnectionInput): Promise<ConnectionRow> {
    const verifier = input.oauthCodeVerifier
      ? this.requireSecretBox().encrypt(input.oauthCodeVerifier)
      : null;

    const state = {
      oauth_state_hash: input.oauthStateHash ?? null,
      oauth_state_expires_at: input.oauthStateExpiresAt ?? null,
      oauth_code_verifier: verifier ? JSON.stringify(verifier) : null,
    };

    const existing = await this.findByTenantAndExternal(
      input.tenantId,
      input.provider,
      input.externalAccountId,
    );

    if (existing) {
      const { data, error } = await this.db
        .from("integration_connections")
        .update({
          ...state,
          scopes: input.scopes ?? existing.scopes ?? [],
          metadata: {
            ...(existing.metadata ?? {}),
            ...(input.metadata ?? {}),
          },
        })
        .eq("id", existing.id)
        .select(
          "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_expires_at, metadata",
        )
        .single();

      if (error) throw error;
      return data as ConnectionRow;
    }

    const { data, error } = await this.db
      .from("integration_connections")
      .insert({
        tenant_id: input.tenantId,
        workspace_id: input.workspaceId,
        provider: input.provider,
        platform: input.platform,
        external_account_id: input.externalAccountId,
        display_name: input.displayName ?? input.externalAccountId,
        scopes: input.scopes ?? [],
        status: "pending",
        metadata: input.metadata ?? {},
        ...state,
      })
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_expires_at, metadata",
      )
      .single();

    if (error) throw error;
    return data as ConnectionRow;
  }

  /** Finds a connection by tenant, provider and account reference. */
  async findByTenantAndExternal(
    tenantId: string,
    provider: string,
    externalAccountId: string,
  ): Promise<ConnectionRow | null> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_ciphertext, token_iv, token_auth_tag, token_expires_at, metadata",
      )
      .eq("tenant_id", tenantId)
      .eq("provider", provider)
      .eq("external_account_id", externalAccountId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return data as ConnectionRow;
  }

  /** Finds the connection that owns an OAuth state hash. */
  async findByStateHash(stateHash: string): Promise<ConnectionRow | null> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_ciphertext, token_iv, token_auth_tag, token_expires_at, metadata",
      )
      .eq("oauth_state_hash", stateHash)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return data as ConnectionRow;
  }

  /** Finds a connection by id, scoped to the tenant. */
  async findByTenantAndId(
    tenantId: string,
    connectionId: string,
  ): Promise<ConnectionRow | null> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_ciphertext, token_iv, token_auth_tag, token_expires_at, metadata",
      )
      .eq("tenant_id", tenantId)
      .eq("id", connectionId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return data as ConnectionRow;
  }

  /**
   * Reads the PKCE verifier and state expiry stored for a connection.
   *
   * The verifier is stored encrypted, so it is decrypted here and only here.
   */
  async authorizationState(
    connectionId: string,
  ): Promise<{ codeVerifier: string | null; stateExpiresAt: string | null }> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select("oauth_code_verifier, oauth_state_expires_at")
      .eq("id", connectionId)
      .maybeSingle();

    if (error) throw error;

    return {
      codeVerifier: this.decryptEnvelope(data?.oauth_code_verifier as string | null),
      stateExpiresAt: (data?.oauth_state_expires_at as string | null) ?? null,
    };
  }

  /** Decrypts a stored envelope, returning null when it is absent or broken. */
  private decryptEnvelope(value: string | null): string | null {
    if (!value) return null;

    try {
      const parsed = JSON.parse(value) as {
        ciphertext?: string;
        iv?: string;
        authTag?: string;
      };
      if (!parsed.ciphertext || !parsed.iv || !parsed.authTag) return null;

      return this.requireSecretBox().decrypt({
        ciphertext: parsed.ciphertext,
        iv: parsed.iv,
        authTag: parsed.authTag,
      });
    } catch {
      return null;
    }
  }

  /** Stores an access token (and refresh token when issued) on a connection. */
  async storeTokens(
    connectionId: string,
    tokens: OAuthTokenSet,
    scopes?: string[],
  ): Promise<void> {
    const secret = this.requireSecretBox();
    const access = secret.encrypt(tokens.accessToken);

    const update: Record<string, unknown> = {
      status: "connected",
      token_ciphertext: access.ciphertext,
      token_iv: access.iv,
      token_auth_tag: access.authTag,
      token_expires_at: tokens.expiresIn
        ? new Date(Date.now() + tokens.expiresIn * 1000).toISOString()
        : null,
      oauth_state_hash: null,
      oauth_state_expires_at: null,
      oauth_code_verifier: null,
      last_error: null,
    };

    if (tokens.refreshToken) {
      const refresh = secret.encrypt(tokens.refreshToken);
      update.token_refresh_ciphertext = refresh.ciphertext;
      update.token_refresh_iv = refresh.iv;
      update.token_refresh_auth_tag = refresh.authTag;
    } else {
      update.token_refresh_ciphertext = null;
      update.token_refresh_iv = null;
      update.token_refresh_auth_tag = null;
    }

    if (scopes && scopes.length > 0) update.scopes = scopes;

    const { error } = await this.db
      .from("integration_connections")
      .update(update)
      .eq("id", connectionId);

    if (error) throw error;
  }

  /** Reads the stored refresh token for a connection. */
  async refreshToken(connectionId: string): Promise<string | null> {
    const { data, error } = await this.db
      .from("integration_connections")
      .select("token_refresh_ciphertext, token_refresh_iv, token_refresh_auth_tag")
      .eq("id", connectionId)
      .maybeSingle();

    if (error) throw error;
    if (!data?.token_refresh_ciphertext || !data.token_refresh_iv || !data.token_refresh_auth_tag) {
      return null;
    }

    return this.requireSecretBox().decrypt({
      ciphertext: data.token_refresh_ciphertext as string,
      iv: data.token_refresh_iv as string,
      authTag: data.token_refresh_auth_tag as string,
    });
  }

  /**
   * Records a connection failure without leaking the provider response body.
   *
   * `downgrade` is false for an abandoned or failed authorization attempt: a
   * connection that already works keeps working and only records the error.
   */
  async markError(
    connectionId: string,
    message: string,
    options: { downgrade?: boolean } = {},
  ): Promise<void> {
    const update: Record<string, unknown> = {
      last_error: message.slice(0, 300),
    };

    if (options.downgrade) {
      update.status = "error";
    } else {
      const current = await this.db
        .from("integration_connections")
        .select("status")
        .eq("id", connectionId)
        .maybeSingle();

      if (current.data?.status === "pending") update.status = "error";
    }

    const { error } = await this.db
      .from("integration_connections")
      .update(update)
      .eq("id", connectionId);

    if (error) throw error;
  }

  /** Clears the pending OAuth state so a state can never be replayed. */
  async clearAuthorizationState(connectionId: string): Promise<void> {
    const { error } = await this.db
      .from("integration_connections")
      .update({
        oauth_state_hash: null,
        oauth_state_expires_at: null,
        oauth_code_verifier: null,
      })
      .eq("id", connectionId);

    if (error) throw error;
  }

  /**
   * Records the provider account a credential belongs to.
   *
   * The account reference the operator typed stays the call target; this is
   * the identity the provider itself reported, so an operator can see which
   * account the credential actually belongs to.
   */
  async markIdentity(
    connectionId: string,
    identity: { id: string | null; name: string | null },
  ): Promise<void> {
    const { error } = await this.db
      .from("integration_connections")
      .update({
        authorized_account_id: identity.id,
        authorized_account_name: identity.name,
      })
      .eq("id", connectionId);

    if (error) throw error;
  }

  /** Merges values into the connection metadata. */
  async updateMetadata(
    connectionId: string,
    values: Record<string, unknown>,
  ): Promise<void> {
    const current = await this.db
      .from("integration_connections")
      .select("metadata")
      .eq("id", connectionId)
      .maybeSingle();

    if (current.error) throw current.error;

    const metadata = {
      ...((current.data?.metadata as Record<string, unknown> | null) ?? {}),
      ...values,
    };

    const { error } = await this.db
      .from("integration_connections")
      .update({ metadata })
      .eq("id", connectionId);

    if (error) throw error;
  }

  /** Marks a connection as live-verified against the provider. */
  async markVerified(connectionId: string, accountLabel?: string): Promise<void> {
    const update: Record<string, unknown> = {
      status: "connected",
      last_synced_at: new Date().toISOString(),
      last_verified_at: new Date().toISOString(),
      last_error: null,
    };

    if (accountLabel) {
      update.display_name = accountLabel.slice(0, 120);
    }

    const { error } = await this.db
      .from("integration_connections")
      .update(update)
      .eq("id", connectionId);

    if (error) throw error;
  }

  /**
   * Removes a connection and the credentials it held.
   *
   * The row carries the encrypted access token, the encrypted refresh token
   * and the OAuth state, so deleting the row is what actually removes the
   * credential from the database. Nothing is left behind that could be used
   * to reach the provider.
   */
  async removeConnection(connectionId: string): Promise<void> {
    const { error } = await this.db
      .from("integration_connections")
      .delete()
      .eq("id", connectionId);

    if (error) throw error;
  }

  async resolve(
    tenantId: string,
    provider: string,
    connectionId?: string,
    options: { allowStatuses?: string[] } = {},
  ): Promise<ResolvedConnection> {
    const query = this.db
      .from("integration_connections")
      .select(
        "id, tenant_id, workspace_id, provider, platform, external_account_id, scopes, status, token_ciphertext, token_iv, token_auth_tag, token_expires_at, metadata",
      )
      .eq("tenant_id", tenantId)
      .eq("provider", provider);

    const { data, error } = connectionId
      ? await query.eq("id", connectionId).maybeSingle()
      : await query.limit(1).maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Integration connection", connectionId ?? provider);

    const row = data as ConnectionRow;
    const allowed = options.allowStatuses ?? ["connected"];
    if (!allowed.includes(row.status)) {
      throw new NotFoundError("Active integration connection", row.id);
    }

    const accessToken = this.decryptAccessToken(row);
    const metadata = (row.metadata ?? {}) as Record<string, unknown>;

    return {
      connectionId: row.id,
      tenantId: row.tenant_id,
      workspaceId: row.workspace_id,
      provider: row.provider,
      platform: row.platform,
      externalAccountId: row.external_account_id,
      scopes: row.scopes ?? [],
      expiresAt: row.token_expires_at,
      metadata,
      credentials: {
        accessToken,
        expiresAt: row.token_expires_at ?? undefined,
        externalAccountId: row.external_account_id,
        scopes: row.scopes ?? [],
        appId: asString(metadata.appId),
        appSecret: asString(metadata.appSecret),
        adAccountId: asString(metadata.adAccountId),
        customerId: asString(metadata.customerId),
        developerToken: this.config.providers.googleAds.developerToken || undefined,
        apiKey: this.providerApiKey(provider, accessToken),
        metadata,
      },
    };
  }

  private decryptAccessToken(row: ConnectionRow): string | undefined {
    if (!row.token_ciphertext || !row.token_iv || !row.token_auth_tag) return undefined;
    return this.requireSecretBox().decrypt({
      ciphertext: row.token_ciphertext,
      iv: row.token_iv,
      authTag: row.token_auth_tag,
    });
  }

  private requireSecretBox(): SecretBox {
    if (!this.secretBox) {
      throw new Error("ENCRYPTION_KEY is not configured; cannot handle provider tokens");
    }
    return this.secretBox;
  }

  /**
   * Resolves the API key for a provider.
   *
   * A token the tenant supplied always wins: the tenant connected its own
   * account, so its key is used in preference to the deployment key.
   */
  private providerApiKey(provider: string, accessToken?: string): string | undefined {
    switch (provider) {
      case "ayrshare":
        return accessToken ?? this.config.providers.ayrshare.apiKey ?? undefined;
      case "upload-post":
        return accessToken ?? this.config.providers.uploadPost.apiKey ?? undefined;
      case "nango":
        return this.config.providers.nango.secretKey ?? undefined;
      case "whatsapp":
        return accessToken ?? undefined;
      default:
        return undefined;
    }
  }
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
