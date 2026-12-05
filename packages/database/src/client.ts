import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "@mediatic/config";

export type SupabaseAdminClient = SupabaseClient;
export type SupabaseUserClient = SupabaseClient;

export function createAdminClient(config: AppConfig): SupabaseAdminClient {
  return createClient(config.supabase.url, config.supabase.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { "x-application-name": "mediatic-api" },
    },
  });
}

export function createUserClient(config: AppConfig, accessToken: string): SupabaseUserClient {
  return createClient(config.supabase.url, config.supabase.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "x-application-name": "mediatic-web",
      },
    },
  });
}
