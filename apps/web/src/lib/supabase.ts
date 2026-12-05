import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { getConfig } from "./config";

let client: SupabaseClient | null = null;
let created = false;

/**
 * Resolves the identity provider origin the browser talks to.
 *
 * A deployment that puts the identity provider behind the same origin as the
 * web app publishes a relative URL, so the browser always calls its own origin
 * and no environment specific host name has to be configured. A hosted
 * deployment publishes the absolute URL of its provider.
 */
export function resolveProviderUrl(supabaseUrl: string, origin: string): string {
  if (supabaseUrl.startsWith("/")) {
    return `${origin.replace(/\/$/, "")}${supabaseUrl.replace(/\/$/, "")}`;
  }

  return supabaseUrl.replace(/\/$/, "");
}

export function getSupabase(): SupabaseClient | null {
  if (!created) {
    created = true;
    const config = getConfig();
    if (config.supabaseUrl && config.supabaseAnonKey) {
      const url = resolveProviderUrl(config.supabaseUrl, window.location.origin);
      client = createClient(url, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      });
    }
  }

  return client;
}

export function isAuthConfigured(): boolean {
  const config = getConfig();
  return config.supabaseUrl.length > 0 && config.supabaseAnonKey.length > 0;
}

export type { Session };
