import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "../http.js";
import type { CapabilityDeclaration, ExecuteOptions, IntegrationAdapter, IntegrationContext } from "../types.js";

const CAPABILITIES: CapabilityDeclaration[] = [
  {
    name: "publish_post",
    kind: "publish",
    risk: "write",
    description: "Publish an organic post through Upload-Post",
    requiresApproval: false,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
  {
    name: "list_profiles",
    kind: "read_content",
    risk: "read",
    description: "List connected social profiles for the account",
    requiresApproval: false,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
  {
    name: "post_analytics",
    kind: "read_analytics",
    risk: "read",
    description: "Read post performance analytics",
    requiresApproval: false,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
];

export class UploadPostAdapter implements IntegrationAdapter {
  readonly provider = "upload-post";
  readonly displayName = "Upload-Post";
  readonly platforms = ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"] as const;
  readonly capabilities = CAPABILITIES;
  readonly verificationStatus = "unverified" as const;

  isConfigured(config: AppConfig): boolean {
    return Boolean(config.providers.uploadPost.apiKey);
  }

  async execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown> {
    const apiKey = context.credentials.apiKey;
    if (!apiKey) {
      throw new AppError("INTEGRATION_UNAVAILABLE", "Upload-Post API key is not configured");
    }

    const base = "https://api.upload-post.com/api";
    const auth = { Authorization: `Bearer ${apiKey}` };

    switch (tool) {
      case "publish_post":
        return httpRequest(
          {
            method: "POST",
            url: `${base}/upload`,
            headers: auth,
            body: {
              user_id: args.userId,
              platforms: args.platforms ?? [args.platform],
              title: args.title,
              body: args.body,
              media: args.mediaUrl ? [{ url: args.mediaUrl }] : undefined,
            },
          },
          options,
        );

      case "list_profiles":
        return httpRequest(
          { method: "GET", url: `${base}/users`, headers: auth },
          options,
        );

      case "post_analytics":
        return httpRequest(
          {
            method: "GET",
            url: `${base}/analytics`,
            headers: auth,
            query: { startDate: args.startDate, endDate: args.endDate },
          },
          options,
        );

      default:
        throw new AppError("NOT_IMPLEMENTED", `Upload-Post tool "${tool}" is not implemented`);
    }
  }
}
