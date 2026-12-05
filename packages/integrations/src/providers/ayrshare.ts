import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "../http.js";
import type { CapabilityDeclaration, ExecuteOptions, IntegrationAdapter, IntegrationContext } from "../types.js";

const CAPABILITIES: CapabilityDeclaration[] = [
  {
    name: "publish_post",
    kind: "publish",
    risk: "write",
    description: "Publish an organic post through Ayrshare",
    requiresApproval: false,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
  {
    name: "publish_bulk",
    kind: "publish",
    risk: "write",
    description: "Publish multiple organic posts through Ayrshare",
    requiresApproval: false,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
  {
    name: "post_history",
    kind: "read_content",
    risk: "read",
    description: "Read published post history",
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
  {
    name: "comments",
    kind: "comment",
    risk: "write",
    description: "List and reply to comments",
    requiresApproval: true,
    platforms: ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"],
  },
  {
    name: "google_search_campaign_create",
    kind: "create_campaign",
    risk: "spend",
    description: "Create a Google Ads search campaign (limited feature set)",
    requiresApproval: true,
    platforms: ["google"],
  },
  {
    name: "meta_boost_post",
    kind: "update_campaign",
    risk: "spend",
    description: "Boost an existing Facebook or Instagram post",
    requiresApproval: true,
    platforms: ["meta"],
  },
];

export class AyrshareAdapter implements IntegrationAdapter {
  readonly provider = "ayrshare";
  readonly displayName = "Ayrshare";
  readonly platforms = ["meta", "linkedin", "x", "youtube", "pinterest", "reddit"] as const;
  readonly capabilities = CAPABILITIES;
  readonly verificationStatus = "unverified" as const;

  isConfigured(config: AppConfig): boolean {
    return Boolean(config.providers.ayrshare.apiKey);
  }

  async execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown> {
    const apiKey = context.credentials.apiKey;
    if (!apiKey) {
      throw new AppError("INTEGRATION_UNAVAILABLE", "Ayrshare API key is not configured");
    }

    const base = "https://api.ayrshare.com";
    const auth = { Authorization: `Bearer ${apiKey}` };

    switch (tool) {
      case "publish_post":
        return httpRequest(
          {
            method: "POST",
            url: `${base}/post`,
            headers: auth,
            body: {
              platform: args.platform,
              text: args.text,
              media: args.mediaUrl ? [{ url: args.mediaUrl }] : undefined,
              schedule_at: args.scheduleAt,
              profileKey: args.profileKey,
            },
          },
          options,
        );

      case "publish_bulk":
        return httpRequest(
          {
            method: "POST",
            url: `${base}/post/bulk`,
            headers: auth,
            body: { posts: args.posts },
          },
          options,
        );

      case "post_history":
        return httpRequest(
          {
            method: "GET",
            url: `${base}/post/history`,
            headers: auth,
            query: { limit: args.limit ?? 50 },
          },
          options,
        );

      case "post_analytics":
        return httpRequest(
          {
            method: "GET",
            url: `${base}/post/analytics`,
            headers: auth,
            query: { startDate: args.startDate, endDate: args.endDate },
          },
          options,
        );

      case "comments":
        return httpRequest(
          {
            method: "GET",
            url: `${base}/comments`,
            headers: auth,
            query: { postId: args.postId },
          },
          options,
        );

      case "google_search_campaign_create":
        return httpRequest(
          {
            method: "POST",
            url: `${base}/ads/google/campaigns`,
            headers: auth,
            body: args,
          },
          options,
        );

      case "meta_boost_post":
        return httpRequest(
          {
            method: "POST",
            url: `${base}/ads/facebook/boost`,
            headers: auth,
            body: args,
          },
          options,
        );

      default:
        throw new AppError("NOT_IMPLEMENTED", `Ayrshare tool "${tool}" is not implemented`);
    }
  }
}
