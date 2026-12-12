import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "../http.js";
import type {
  AdapterEndpoint,
  CapabilityDeclaration,
  ExecuteOptions,
  IntegrationAdapter,
  IntegrationContext,
} from "../types.js";
import type { Platform } from "@mediatic/shared";
import type { EndpointSpec, PlatformDescriptor } from "./types.js";

/**
 * Executes endpoints declared by a platform descriptor.
 *
 * One generic executor serves every direct platform API, so adding a
 * platform means adding a descriptor rather than another bespoke client.
 * Credentials stay inside the integration layer and are never returned to
 * the caller.
 */
export class DirectPlatformAdapter implements IntegrationAdapter {
  readonly provider: string;
  readonly displayName: string;
  readonly platforms: readonly Platform[];
  readonly capabilities: CapabilityDeclaration[];
  readonly endpoints: AdapterEndpoint[];
  readonly verificationStatus = "unverified" as const;

  private readonly descriptor: PlatformDescriptor;
  private readonly config: AppConfig;

  constructor(descriptor: PlatformDescriptor, config: AppConfig) {
    this.descriptor = descriptor;
    this.config = config;
    this.provider = descriptor.provider;
    this.displayName = descriptor.displayName;
    this.platforms = [descriptor.platform];
    this.capabilities = descriptor.endpoints.map((endpoint) => ({
      name: endpoint.name,
      kind: endpoint.kind,
      risk: endpoint.risk,
      description: endpoint.description,
      requiresApproval: endpoint.requiresApproval,
      platforms: [descriptor.platform],
    }));
    this.endpoints = descriptor.endpoints.map((endpoint) => ({
      name: endpoint.name,
      kind: endpoint.kind,
      risk: endpoint.risk,
      description: endpoint.description,
      requiresApproval: endpoint.requiresApproval,
      path: endpoint.path,
      ...(endpoint.bodyFields ? { bodyFields: endpoint.bodyFields } : {}),
      ...(endpoint.bodyFieldTypes ? { bodyFieldTypes: endpoint.bodyFieldTypes } : {}),
      ...(endpoint.query ? { query: endpoint.query } : {}),
    }));
  }

  get approvalGates(): string[] {
    return this.descriptor.approvalGates;
  }

  isConfigured(config: AppConfig): boolean {
    const provider = config.providers;
    switch (this.descriptor.provider) {
      case "meta":
        return Boolean(provider.meta.appId && provider.meta.appSecret);
      case "google":
        return Boolean(
          provider.google.oauthClientId &&
            provider.google.oauthClientSecret &&
            provider.googleAds.developerToken,
        );
      case "youtube":
        return Boolean(provider.google.oauthClientId && provider.google.oauthClientSecret);
      case "tiktok":
        return Boolean(provider.tiktok.clientKey && provider.tiktok.clientSecret);
      case "linkedin":
        return Boolean(provider.linkedin.clientId && provider.linkedin.clientSecret);
      case "x":
        return Boolean(provider.x.apiKey && provider.x.apiSecret);
      case "pinterest":
        return Boolean(provider.pinterest.appId && provider.pinterest.appSecret);
      case "reddit":
        return Boolean(provider.reddit.clientId && provider.reddit.clientSecret);
      case "snapchat":
        return Boolean(provider.snap.clientId && provider.snap.clientSecret);
      case "whatsapp":
        return true;
      default:
        return false;
    }
  }

  async execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown> {
    const endpoint =
      this.descriptor.endpoints.find((candidate) => candidate.name === tool) ??
      (this.descriptor.verifyEndpoint?.name === tool ? this.descriptor.verifyEndpoint : undefined);

    if (!endpoint) {
      throw new AppError("NOT_IMPLEMENTED", `${this.descriptor.provider} tool "${tool}" is not implemented`);
    }

    const path = fillPathTemplate(endpoint.path, args);
    const url = `${endpoint.baseUrl ?? this.descriptor.baseUrl}${path}`;
    const query = { ...endpoint.query } as Record<string, string>;
    const body = { ...endpoint.staticBody } as Record<string, unknown>;

    for (const [argName, bodyKey] of Object.entries(endpoint.bodyFields ?? {})) {
      const value = args[argName];
      if (value !== undefined && value !== null) setNested(body, bodyKey, value);
    }

    const headers: Record<string, string> = { ...endpoint.headers };
    const token = context.credentials.accessToken;

    switch (endpoint.placement) {
      case "bearer":
        if (!token) throw new AppError("INTEGRATION_UNAVAILABLE", `${this.descriptor.provider} access token is missing`);
        headers.Authorization = `Bearer ${token}`;
        break;
      case "query_token":
        if (!token) throw new AppError("INTEGRATION_UNAVAILABLE", `${this.descriptor.provider} access token is missing`);
        query.access_token = token;
        break;
      case "app_secret_proof": {
        if (!token) throw new AppError("INTEGRATION_UNAVAILABLE", `${this.descriptor.provider} access token is missing`);
        const appSecret = this.appSecretFor(this.descriptor.provider);
        query.access_token = token;
        if (appSecret) query.appsecret_proof = appSecret;
        break;
      }
      case "header_token":
        if (!token) throw new AppError("INTEGRATION_UNAVAILABLE", `${this.descriptor.provider} access token is missing`);
        headers["X-API-Key"] = token;
        break;
      case "none":
        break;
    }

    if (this.descriptor.provider === "google") {
      const developerToken = this.config.providers.googleAds.developerToken;
      if (developerToken) headers["developer-token"] = developerToken;
      if (this.config.providers.googleAds.loginCustomerId) {
        headers["login-customer-id"] = this.config.providers.googleAds.loginCustomerId;
      }
    }

    return httpRequest(
      {
        method: endpoint.method,
        url,
        headers,
        query,
        body: endpoint.method === "GET" ? undefined : body,
      },
      options,
    );
  }

  private appSecretFor(provider: string): string | undefined {
    switch (provider) {
      case "meta":
        return this.config.providers.meta.appSecret || undefined;
      case "linkedin":
        return this.config.providers.linkedin.clientSecret || undefined;
      case "pinterest":
        return this.config.providers.pinterest.appSecret || undefined;
      case "reddit":
        return this.config.providers.reddit.clientSecret || undefined;
      case "snapchat":
        return this.config.providers.snap.clientSecret || undefined;
      default:
        return undefined;
    }
  }
}

export function fillPathTemplate(template: string, args: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      throw new AppError("VALIDATION_FAILED", `Missing required argument "${key}"`, {
        details: { argument: key, provider: template },
      });
    }
    return encodeURIComponent(String(value));
  });
}

export function setNested(target: Record<string, unknown>, dottedKey: string, value: unknown): void {
  const segments = dottedKey.split(".");
  let cursor = target;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index] as string;
    const existing = cursor[segment];
    if (typeof existing !== "object" || existing === null) {
      cursor[segment] = {};
    }
    cursor = cursor[segment] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1] as string] = value;
}

export function endpointFor(descriptor: PlatformDescriptor, tool: string): EndpointSpec | undefined {
  return descriptor.endpoints.find((endpoint) => endpoint.name === tool);
}
