import type { AppConfig } from "@mediatic/config";
import type { SupabaseAdminClient } from "@mediatic/database";

export interface SiteContent {
  [key: string]: string;
}

export interface ConnectorAllowlist {
  providers: string[];
  channels: string[];
}

export interface ChannelDescriptor {
  id: string;
  label: string;
  blurb: string;
  provider: string;
  platform: string;
  canPublish: boolean;
}

const CONNECTOR_ALLOWLIST_KEY = "connector_allowlist";

/**
 * The channels a customer can connect.
 *
 * Each entry is one thing a customer recognises. Facebook and Instagram are
 * separate channels that share one Meta sign-in, so a customer authorises Meta
 * once and can use both.
 */
export const CHANNEL_CATALOGUE: ChannelDescriptor[] = [
  {
    id: "facebook",
    label: "Facebook",
    blurb: "Post to the Facebook pages you manage.",
    provider: "meta",
    platform: "meta",
    canPublish: true,
  },
  {
    id: "instagram",
    label: "Instagram",
    blurb: "Publish reels, stories and posts to the Instagram accounts you manage.",
    provider: "meta",
    platform: "meta",
    canPublish: true,
  },
  {
    id: "google_ads",
    label: "Google Ads",
    blurb: "Build and adjust campaigns on your Google Ads account.",
    provider: "google",
    platform: "google",
    canPublish: false,
  },
  {
    id: "youtube",
    label: "YouTube",
    blurb: "Upload videos to your channel and read how they perform.",
    provider: "youtube",
    platform: "youtube",
    canPublish: true,
  },
  {
    id: "tiktok",
    label: "TikTok",
    blurb: "Publish videos to the TikTok accounts you manage.",
    provider: "tiktok",
    platform: "tiktok",
    canPublish: true,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    blurb: "Post to your company page and personal profile.",
    provider: "linkedin",
    platform: "linkedin",
    canPublish: true,
  },
  {
    id: "x",
    label: "X",
    blurb: "Publish posts from the X account you connect.",
    provider: "x",
    platform: "x",
    canPublish: true,
  },
  {
    id: "pinterest",
    label: "Pinterest",
    blurb: "Create pins on your boards and run Pinterest campaigns.",
    provider: "pinterest",
    platform: "pinterest",
    canPublish: true,
  },
  {
    id: "reddit",
    label: "Reddit",
    blurb: "Post to the subreddits you choose.",
    provider: "reddit",
    platform: "reddit",
    canPublish: true,
  },
  {
    id: "snapchat",
    label: "Snapchat",
    blurb: "Run Snapchat ads and read the results.",
    provider: "snapchat",
    platform: "snapchat",
    canPublish: false,
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    blurb: "Send approved messages to your WhatsApp business number.",
    provider: "whatsapp",
    platform: "whatsapp",
    canPublish: false,
  },
];

export function isSiteAdmin(email: string, config: AppConfig): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return config.site.adminEmails.includes(normalized);
}

export async function readSiteContent(db: SupabaseAdminClient): Promise<SiteContent> {
  const { data, error } = await db.from("site_content").select("content_key, value");
  if (error) throw error;

  const content: SiteContent = {};
  for (const row of data ?? []) {
    const key = row.content_key as string;
    const value = row.value as string;
    if (key) content[key] = value;
  }
  return content;
}

export async function writeSiteContent(
  db: SupabaseAdminClient,
  content: SiteContent,
  updatedBy: string | null,
): Promise<void> {
  const entries = Object.entries(content);
  if (entries.length === 0) return;

  const { error } = await db.from("site_content").upsert(
    entries.map(([content_key, value]) => ({
      content_key,
      value,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "content_key" },
  );

  if (error) throw error;
}

export async function readAllowlist(
  db: SupabaseAdminClient,
  config: AppConfig,
): Promise<ConnectorAllowlist> {
  const { data, error } = await db
    .from("site_settings")
    .select("value")
    .eq("setting_key", CONNECTOR_ALLOWLIST_KEY)
    .maybeSingle();

  if (error) throw error;

  const stored = (data?.value ?? null) as Partial<ConnectorAllowlist> | null;
  const providers = Array.isArray(stored?.providers)
    ? stored.providers.filter((entry): entry is string => typeof entry === "string")
    : config.site.connectorProviders;
  const channels = Array.isArray(stored?.channels)
    ? stored.channels.filter((entry): entry is string => typeof entry === "string")
    : config.site.connectorChannels;

  return { providers, channels };
}

export async function writeAllowlist(
  db: SupabaseAdminClient,
  allowlist: ConnectorAllowlist,
  updatedBy: string | null,
): Promise<void> {
  const { error } = await db.from("site_settings").upsert(
    {
      setting_key: CONNECTOR_ALLOWLIST_KEY,
      value: allowlist as unknown as Record<string, unknown>,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );

  if (error) throw error;
}

/**
 * The channels a customer may connect right now.
 *
 * A channel is offered when the site owner named it and the provider behind it
 * is also enabled, so enabling a provider without naming its channels never
 * exposes an unfinished integration.
 */
export function offeredChannels(allowlist: ConnectorAllowlist): ChannelDescriptor[] {
  const providers = new Set(allowlist.providers);
  const named = new Set(allowlist.channels);

  return CHANNEL_CATALOGUE.filter(
    (channel) => named.has(channel.id) && providers.has(channel.provider),
  );
}

/**
 * Keeps an allowlist honest.
 *
 * A channel that is named without its provider is dropped, and unknown names
 * are ignored, so the site owner can never enable something that does not
 * exist.
 */
export function normaliseAllowlist(
  requested: { providers?: unknown; channels?: unknown },
  fallback: ConnectorAllowlist,
): ConnectorAllowlist {
  const knownProviders = new Set(CHANNEL_CATALOGUE.map((channel) => channel.provider));
  const knownChannels = new Set(CHANNEL_CATALOGUE.map((channel) => channel.id));

  const providers = Array.isArray(requested.providers)
    ? requested.providers.filter(
        (entry): entry is string => typeof entry === "string" && knownProviders.has(entry),
      )
    : fallback.providers;

  const channels = Array.isArray(requested.channels)
    ? requested.channels.filter(
        (entry): entry is string => typeof entry === "string" && knownChannels.has(entry),
      )
    : fallback.channels;

  const providerSet = new Set(providers);
  const kept = channels.filter((channel) => {
    const descriptor = CHANNEL_CATALOGUE.find((candidate) => candidate.id === channel);
    return descriptor ? providerSet.has(descriptor.provider) : false;
  });

  return { providers, channels: kept.length > 0 ? kept : fallback.channels };
}
