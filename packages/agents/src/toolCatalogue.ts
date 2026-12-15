import type { CapabilityKind } from "@mediatic/shared";
import type { IntegrationRegistry, QualifiedEndpoint } from "@mediatic/integrations";
import type { LlmToolDefinition } from "./llm/types.js";
import type { AgentSpec } from "./registry.js";

/**
 * A tool an agent may call, resolved to a concrete platform endpoint.
 *
 * The agent registry names capabilities in the abstract ("publish_post",
 * "read_analytics"). The integration layer knows the concrete endpoints
 * ("meta.publish_post", "google.campaign_report"). This module is the bridge:
 * it turns the abstract list into the provider-qualified names the model is
 * given and the executor is called with.
 */
export interface ResolvedTool {
  /** The abstract capability name from the agent spec. Policy is checked against this. */
  policyTool: string;
  /** Provider-qualified tool name, for example "meta.publish_post". */
  qualifiedName: string;
  /** Name handed to the model. Model APIs reject dots, so it uses "__". */
  modelName: string;
  /** Integration provider that serves the endpoint. */
  provider: string;
  /** Endpoint name inside the provider descriptor. */
  endpoint: string;
  /** Capability kind, for example "publish" or "read_analytics". */
  kind: CapabilityKind;
  /** Risk level declared by the endpoint. */
  risk: string;
  /** Human readable description handed to the model. */
  description: string;
  /** Whether the endpoint itself demands a human decision. */
  requiresApproval: boolean;
  /** JSON schema for the endpoint arguments. */
  inputSchema: Record<string, unknown>;
}

/**
 * Which endpoints serve each abstract capability.
 *
 * The mapping is explicit on purpose. A capability is a promise about what an
 * agent may do, and only the endpoints that genuinely complete that promise
 * belong to it. Matching on a capability kind alone pulled in endpoints that
 * cannot finish the job on their own: an Instagram media container that needs
 * a second call to publish, and a TikTok upload that only creates a draft.
 */
const CAPABILITY_ENDPOINTS: Record<string, readonly string[]> = {
  publish_post: [
    "meta.publish_post",
    "linkedin.publish_post",
    "x.publish_post",
    "pinterest.create_pin",
    "reddit.submit_post",
  ],
  publish_media: ["youtube.publish_video", "tiktok.publish_video"],
  publish_video: ["youtube.publish_video", "tiktok.publish_video"],
  create_campaign: [
    "meta.create_campaign",
    "meta.create_ad_set",
    "meta.create_ad",
    "google.mutate_campaign",
    "pinterest.create_campaign",
    "snapchat.create_campaign",
  ],
  update_budget: ["meta.update_budget", "google.mutate_budget"],
  pause_campaign: ["meta.pause_campaign"],
  read_analytics: [
    "meta.read_post_insights",
    "meta.ads_insights",
    "google.search",
    "google.list_campaigns",
    "youtube.video_statistics",
    "pinterest.campaign_analytics",
    "snapchat.campaign_report",
  ],
  read_content: [
    "meta.read_page_posts",
    "youtube.list_videos",
    "tiktok.query_posts",
    "linkedin.read_posts",
    "linkedin.read_organization",
    "x.read_post",
    "pinterest.list_pins",
    "reddit.list_posts",
  ],
};

/**
 * Endpoints that are never offered to an agent.
 *
 * The reason is written down because each one looks plausible in a list and
 * fails in use: an agent cannot chain two calls from one plan, so a
 * multi-step endpoint would leave work half done.
 */
const EXCLUDED_ENDPOINTS = new Map<string, string>([
  [
    "publish_instagram_media",
    "Creates an Instagram container; publishing it needs a second call with the creation id.",
  ],
  [
    "publish_instagram_media_publish",
    "Publishes a prepared Instagram container; needs a creation id from a previous call.",
  ],
  ["upload_draft", "Creates a private draft rather than publishing."],
]);

/**
 * The internal tool content-producing agents use to hand a finished draft to
 * the platform. It is not a provider endpoint: the runner intercepts it and
 * writes a content item instead of calling out to a platform.
 */
export const SUBMIT_CONTENT_TOOL = "mediatic.submit_content";

export const SUBMIT_CONTENT_MODEL_NAME = "mediatic__submit_content";

export const SUBMIT_CONTENT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short title for the content item" },
    body: { type: "string", description: "The finished copy, ready to publish" },
    objective: {
      type: "string",
      enum: ["awareness", "traffic", "engagement", "leads", "sales"],
      description: "What this content is meant to achieve",
    },
    platforms: {
      type: "array",
      items: { type: "string" },
      description: "Platforms the content is written for, for example meta, linkedin",
    },
    content_format: {
      type: "string",
      enum: ["post", "carousel", "story", "reel", "video", "image", "ad", "email", "script"],
      description: "The shape the content takes",
    },
    media_asset_ids: {
      type: "array",
      items: { type: "string" },
      description: "The finished images or videos that belong with this content",
    },
  },
  required: ["title", "body", "objective"],
};

export const RENDER_IMAGE_TOOL = "mediatic.render_image";
export const RENDER_IMAGE_MODEL_NAME = "mediatic__render_image";
export const RENDER_VIDEO_TOOL = "mediatic.render_video";
export const RENDER_VIDEO_MODEL_NAME = "mediatic__render_video";
export const CAPTURE_SITE_TOOL = "mediatic.capture_site";
export const CAPTURE_SITE_MODEL_NAME = "mediatic__capture_site";

export type MediaToolKind = "image" | "video" | "capture";

export interface MediaTool {
  tool: string;
  modelName: string;
  kind: MediaToolKind;
  description: string;
  inputSchema: Record<string, unknown>;
}

const MEDIA_TOOLS: Record<string, MediaTool> = {
  render_image: {
    tool: RENDER_IMAGE_TOOL,
    modelName: RENDER_IMAGE_MODEL_NAME,
    kind: "image",
    description:
      "Produce an image for a brief. Describe the picture in full: the subject, the setting, the light, the colours and any words that must appear.",
    inputSchema: {
      type: "object",
      properties: {
        brief: { type: "string", description: "The full description of the picture to produce" },
        title: { type: "string", description: "A short name for the image" },
        format: { type: "string", description: "The channel format, for example square or portrait" },
        aspectRatio: { type: "string", description: "The shape, for example 1:1 or 9:16" },
      },
      required: ["brief"],
    },
  },
  render_video: {
    tool: RENDER_VIDEO_TOOL,
    modelName: RENDER_VIDEO_MODEL_NAME,
    kind: "video",
    description:
      "Produce a short video for a brief. Describe the scenes, the order they appear in, the words on screen and how long the video should be.",
    inputSchema: {
      type: "object",
      properties: {
        brief: { type: "string", description: "The full description of the video to produce" },
        title: { type: "string", description: "A short name for the video" },
        format: { type: "string", description: "The channel format, for example reel or story" },
        aspectRatio: { type: "string", description: "The shape, for example 9:16 or 16:9" },
      },
      required: ["brief"],
    },
  },
  capture_site: {
    tool: CAPTURE_SITE_TOOL,
    modelName: CAPTURE_SITE_MODEL_NAME,
    kind: "capture",
    description:
      "Take a picture of a website, so the work can follow what the business actually looks like.",
    inputSchema: {
      type: "object",
      properties: {
        siteUrl: { type: "string", description: "The address of the website to capture" },
        brief: { type: "string", description: "What the picture should be used for" },
        title: { type: "string", description: "A short name for the picture" },
        aspectRatio: { type: "string", description: "The shape, for example 16:9 or 9:16" },
      },
      required: ["siteUrl", "brief"],
    },
  },
};

/**
 * The media tools an agent may use.
 *
 * These are internal tools, not platform endpoints: they ask the media worker
 * for an asset rather than calling a social network. They are listed on the
 * agent spec so a role only gets the ones that fit its job.
 */
export function mediaToolsFor(spec: AgentSpec): MediaTool[] {
  const requested = spec.mediaTools ?? [];
  return requested
    .map((name) => MEDIA_TOOLS[name])
    .filter((tool): tool is MediaTool => Boolean(tool));
}

/** The model-facing definitions of the media tools an agent may use. */
export function mediaToolDefinitions(spec: AgentSpec): LlmToolDefinition[] {
  return mediaToolsFor(spec).map((tool) => ({
    name: tool.modelName,
    description: tool.description,
    inputSchema: tool.inputSchema,
  }));
}

/** Finds the media tool a model called. */
export function findMediaTool(tools: MediaTool[], name: string): MediaTool | undefined {
  return tools.find((tool) => tool.modelName === name || tool.tool === name);
}

/** The tool definition for the internal content submission tool. */
export function submitContentToolDefinition(): LlmToolDefinition {
  return {
    name: SUBMIT_CONTENT_MODEL_NAME,
    description:
      "Hand a finished piece of copy to the platform. Call this once for every piece of content you wrote.",
    inputSchema: SUBMIT_CONTENT_SCHEMA,
  };
}

/**
 * Builds the argument schema for a platform endpoint.
 *
 * The path placeholders become required string arguments, and the body fields
 * become optional arguments. A model that follows the schema produces
 * arguments the adapter can use without guessing.
 */
function schemaForEndpoint(endpoint: QualifiedEndpoint["endpoint"]): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const match of endpoint.path?.matchAll(/\{([a-zA-Z0-9_]+)\}/g) ?? []) {
    const name = match[1];
    if (!name) continue;
    properties[name] = { type: "string", description: `Identifier for ${name}` };
    required.push(name);
  }

  for (const [name, bodyKey] of Object.entries(endpoint.bodyFields ?? {})) {
    if (properties[name]) continue;
    properties[name] = {
      type: endpoint.bodyFieldTypes?.[name] ?? "string",
      description: `Value for ${bodyKey}`,
    };
  }

  for (const name of Object.keys(endpoint.query ?? {})) {
    if (properties[name]) continue;
    properties[name] = { type: "string", description: `Value for ${name}` };
  }

  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: true,
  };
}

/**
 * Turns a qualified endpoint name into a name a model may call.
 *
 * Anthropic, Google and OpenAI all restrict tool names to letters, digits,
 * underscores and dashes. A dot is not allowed, so the provider separator
 * becomes a double underscore.
 */
export function toModelToolName(qualifiedName: string): string {
  const sanitized = qualifiedName.replace(/\./g, "__").replace(/[^a-zA-Z0-9_-]/g, "_");
  if (sanitized.length <= 64) return sanitized;
  return `${sanitized.slice(0, 55)}_${shortHash(qualifiedName)}`;
}

/**
 * Turns a model tool name back into a qualified endpoint name.
 *
 * The mapping is only applied when the prefix names a provider the registry
 * knows, so an unknown name is returned untouched rather than guessed at.
 */
export function fromModelToolName(modelName: string, registry: IntegrationRegistry): string {
  const separator = modelName.indexOf("__");
  if (separator <= 0) return modelName;

  const provider = modelName.slice(0, separator);
  const endpoint = modelName.slice(separator + 2);
  const known = registry.endpoints().some((candidate) => candidate.provider === provider);

  return known ? `${provider}.${endpoint}` : modelName;
}

function shortHash(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33) ^ value.charCodeAt(index);
  }
  return Math.abs(hash).toString(36);
}

/** True when an endpoint must never be handed to an agent. */
function isExcluded(candidate: QualifiedEndpoint): boolean {
  if (candidate.endpoint.risk === "destructive") return true;
  return EXCLUDED_ENDPOINTS.has(candidate.endpoint.name);
}

/**
 * Resolves every tool an agent spec allows to concrete platform endpoints.
 *
 * Only endpoints listed for the capability are offered, destructive and
 * multi-step endpoints are refused, and an optional provider filter keeps the
 * catalogue to the platforms the tenant has actually connected.
 */
export function resolveAgentTools(
  registry: IntegrationRegistry,
  spec: AgentSpec,
  options: { providers?: readonly string[] } = {},
): ResolvedTool[] {
  const available = new Map(
    registry.endpoints().map((candidate) => [candidate.qualifiedName, candidate] as const),
  );
  const providers = options.providers ? new Set(options.providers) : undefined;
  const resolved: ResolvedTool[] = [];

  for (const policyTool of spec.tools) {
    for (const qualifiedName of CAPABILITY_ENDPOINTS[policyTool] ?? []) {
      const candidate = available.get(qualifiedName);
      if (!candidate) continue;
      if (isExcluded(candidate)) continue;
      if (providers && !providers.has(candidate.provider)) continue;

      resolved.push({
        policyTool,
        qualifiedName,
        modelName: toModelToolName(qualifiedName),
        provider: candidate.provider,
        endpoint: candidate.endpoint.name,
        kind: candidate.endpoint.kind,
        risk: candidate.endpoint.risk,
        description: candidate.endpoint.description,
        requiresApproval: candidate.endpoint.requiresApproval || spec.approvalTools.includes(policyTool),
        inputSchema: schemaForEndpoint(candidate.endpoint),
      });
    }
  }

  return resolved;
}

/**
 * Finds the capability a qualified endpoint belongs to.
 *
 * The lookup does not depend on the tenant's connections, so a resumed run can
 * still work out which policy applies to a call it planned earlier.
 */
export function policyToolForEndpoint(
  registry: IntegrationRegistry,
  spec: AgentSpec,
  qualifiedName: string,
): string | undefined {
  const endpoint = registry.resolveEndpoint(qualifiedName);
  if (!endpoint) return undefined;

  for (const policyTool of spec.tools) {
    const allowed = CAPABILITY_ENDPOINTS[policyTool] ?? [];
    if (allowed.includes(qualifiedName)) return policyTool;
    if (allowed.includes(`${endpoint.provider}.${endpoint.endpoint.name}`)) return policyTool;
  }

  return undefined;
}

/**
 * Finds the resolved tool for a name the model used.
 *
 * The lookup accepts the model-safe name, the qualified name and the bare
 * endpoint name, so a model that answers with any of the three resolves.
 */
export function findResolvedTool(tools: ResolvedTool[], name: string): ResolvedTool | undefined {
  const exact = tools.find((tool) => tool.qualifiedName === name);
  if (exact) return exact;

  const byModelName = tools.find((tool) => tool.modelName === name);
  if (byModelName) return byModelName;

  return tools.find((tool) => tool.endpoint === name);
}

/**
 * Reads the endpoint a qualified name refers to.
 *
 * Used by the runner to decide whether a call needs a human decision before
 * it reaches the provider.
 */
export function qualifiedEndpoint(
  registry: IntegrationRegistry,
  qualifiedName: string,
): QualifiedEndpoint | undefined {
  return registry.resolveEndpoint(qualifiedName);
}
