import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "../http.js";
import type { CapabilityDeclaration, ExecuteOptions, IntegrationAdapter, IntegrationContext } from "../types.js";

const CAPABILITIES: CapabilityDeclaration[] = [
  {
    name: "oauth_connect",
    kind: "oauth",
    risk: "write",
    description: "Create an OAuth connection through Nango token custody",
    requiresApproval: true,
    platforms: ["meta", "google", "tiktok", "linkedin", "x", "pinterest", "reddit", "snapchat", "whatsapp"],
  },
  {
    name: "proxy_request",
    kind: "read_analytics",
    risk: "read",
    description: "Call a provider API through the Nango proxy",
    requiresApproval: false,
    platforms: ["meta", "google", "tiktok"],
  },
  {
    name: "list_connections",
    kind: "oauth",
    risk: "read",
    description: "List Nango connections for the tenant",
    requiresApproval: false,
    platforms: ["meta", "google", "tiktok", "linkedin", "x", "pinterest", "reddit", "snapchat", "whatsapp"],
  },
];

export class NangoAdapter implements IntegrationAdapter {
  readonly provider = "nango";
  readonly displayName = "Nango";
  readonly platforms = ["meta", "google", "tiktok", "linkedin", "x", "pinterest", "reddit", "snapchat", "whatsapp"] as const;
  readonly capabilities = CAPABILITIES;
  readonly verificationStatus = "unverified" as const;

  isConfigured(config: AppConfig): boolean {
    return Boolean(config.providers.nango.secretKey);
  }

  async execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown> {
    const secretKey = context.credentials.apiKey;
    if (!secretKey) {
      throw new AppError("INTEGRATION_UNAVAILABLE", "Nango secret key is not configured");
    }

    const auth = { Authorization: `Bearer ${secretKey}` };

    switch (tool) {
      case "oauth_connect":
        return httpRequest(
          {
            method: "POST",
            url: `https://api.nango.dev/connections/${encodeURIComponent(String(args.connectionId))}`,
            headers: auth,
            body: {
              provider_config_key: args.providerConfigKey,
              metadata: { tenant_id: context.tenantId, ...(args.metadata as object) },
            },
          },
          options,
        );

      case "proxy_request":
        return httpRequest(
          {
            method: (args.method as "GET") ?? "GET",
            url: `https://api.nango.dev/proxy/${encodeURIComponent(String(args.provider))}/${String(args.path).replace(/^\//, "")}`,
            headers: { ...auth, "X-Nango-Connection-Id": context.externalAccountId },
            body: args.body,
          },
          options,
        );

      case "list_connections":
        return httpRequest(
          {
            method: "GET",
            url: "https://api.nango.dev/connections",
            headers: auth,
            query: { environment: args.environment ?? "production" },
          },
          options,
        );

      default:
        throw new AppError("NOT_IMPLEMENTED", `Nango tool "${tool}" is not implemented`);
    }
  }
}
