import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";
import { httpRequest } from "../http.js";
import type { CapabilityDeclaration, ExecuteOptions, IntegrationAdapter, IntegrationContext } from "../types.js";

const GRAPH_VERSION = "v21.0";

const CAPABILITIES: CapabilityDeclaration[] = [
  {
    name: "meta_create_campaign",
    kind: "create_campaign",
    risk: "spend",
    description: "Create a Meta Ads campaign",
    requiresApproval: true,
    platforms: ["meta"],
  },
  {
    name: "meta_create_ad_set",
    kind: "create_campaign",
    risk: "spend",
    description: "Create a Meta ad set with targeting and budget",
    requiresApproval: true,
    platforms: ["meta"],
  },
  {
    name: "meta_create_ad",
    kind: "create_campaign",
    risk: "spend",
    description: "Create a Meta ad with a creative",
    requiresApproval: true,
    platforms: ["meta"],
  },
  {
    name: "meta_update_budget",
    kind: "update_campaign",
    risk: "spend",
    description: "Update Meta ad set daily or lifetime budget",
    requiresApproval: true,
    platforms: ["meta"],
  },
  {
    name: "meta_pause_campaign",
    kind: "pause_campaign",
    risk: "write",
    description: "Pause a Meta campaign or ad set",
    requiresApproval: true,
    platforms: ["meta"],
  },
  {
    name: "meta_insights",
    kind: "read_analytics",
    risk: "read",
    description: "Read Meta Ads insights",
    requiresApproval: false,
    platforms: ["meta"],
  },
  {
    name: "meta_publish_post",
    kind: "publish",
    risk: "write",
    description: "Publish an organic post to a Facebook Page or Instagram account",
    requiresApproval: false,
    platforms: ["meta"],
  },
];

export class MetaAdsAdapter implements IntegrationAdapter {
  readonly provider = "meta";
  readonly displayName = "Meta Marketing API";
  readonly platforms = ["meta"] as const;
  readonly capabilities = CAPABILITIES;
  readonly verificationStatus = "unverified" as const;

  isConfigured(config: AppConfig): boolean {
    return Boolean(config.providers.meta.appId && config.providers.meta.appSecret);
  }

  async execute(
    tool: string,
    context: IntegrationContext,
    args: Record<string, unknown>,
    options?: ExecuteOptions,
  ): Promise<unknown> {
    const accessToken = context.credentials.accessToken;
    if (!accessToken) {
      throw new AppError("INTEGRATION_UNAVAILABLE", "Meta access token is missing for this connection");
    }

    const adAccountId = context.credentials.adAccountId;
    const headers = { Authorization: `Bearer ${accessToken}` };

    switch (tool) {
      case "meta_create_campaign": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/act_${adAccountId}/campaigns`,
            headers,
            body: {
              name: args.name,
              objective: args.objective ?? "OUTCOME_AWARENESS",
              special_ad_categories: args.specialAdCategories ?? [],
              daily_budget: args.dailyBudget !== undefined ? String(Math.round(Number(args.dailyBudget) * 100)) : undefined,
              lifetime_budget: args.lifetimeBudget !== undefined ? String(Math.round(Number(args.lifetimeBudget) * 100)) : undefined,
              status: args.status ?? "PAUSED",
            },
          },
          options,
        );
      }

      case "meta_create_ad_set": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/act_${adAccountId}/adsets`,
            headers,
            body: {
              name: args.name,
              campaign_id: args.campaignId,
              daily_budget: args.dailyBudget !== undefined ? String(Math.round(Number(args.dailyBudget) * 100)) : undefined,
              targeting: args.targeting,
              billing_event: args.billingEvent ?? "IMPRESSIONS",
              optimization_goal: args.optimizationGoal,
              status: args.status ?? "PAUSED",
            },
          },
          options,
        );
      }

      case "meta_create_ad": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/act_${adAccountId}/ads`,
            headers,
            body: {
              name: args.name,
              adset_id: args.adSetId,
              creative: args.creative,
              status: args.status ?? "PAUSED",
            },
          },
          options,
        );
      }

      case "meta_update_budget": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/${args.adSetId}`,
            headers,
            body: {
              daily_budget:
                args.dailyBudget !== undefined ? String(Math.round(Number(args.dailyBudget) * 100)) : undefined,
              lifetime_budget:
                args.lifetimeBudget !== undefined ? String(Math.round(Number(args.lifetimeBudget) * 100)) : undefined,
            },
          },
          options,
        );
      }

      case "meta_pause_campaign": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/${args.objectId}`,
            headers,
            body: { status: "PAUSED" },
          },
          options,
        );
      }

      case "meta_insights": {
        requireField(adAccountId, "adAccountId");
        return httpRequest(
          {
            method: "GET",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/act_${adAccountId}/insights`,
            headers,
            query: {
              fields: (args.fields as string) ?? "impressions,clicks,spend,ctr,cpc",
              time_range: JSON.stringify({
                since: args.since ?? "",
                until: args.until ?? "",
              }),
              access_token: accessToken,
            },
          },
          options,
        );
      }

      case "meta_publish_post": {
        const pageId =
          typeof args.pageId === "string" ? args.pageId : context.credentials.externalAccountId;
        requireField(pageId, "pageId");
        return httpRequest(
          {
            method: "POST",
            url: `https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/feed`,
            headers,
            body: { message: args.message, link: args.link, access_token: accessToken },
          },
          options,
        );
      }

      default:
        throw new AppError("NOT_IMPLEMENTED", `Meta tool "${tool}" is not implemented`);
    }
  }
}

function requireField(value: string | undefined, name: string): asserts value is string {
  if (!value) {
    throw new AppError("INTEGRATION_UNAVAILABLE", `${name} is required for this operation`);
  }
}
