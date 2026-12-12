export interface RuntimeConfig {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** Clerk publishable key. Identifies the sign-in application, holds no secret. */
  clerkPublishableKey: string;
  theme: "light" | "dark" | "system";
  demoAccount: { email: string; password: string } | null;
}

export const DEFAULT_CONFIG: RuntimeConfig = {
  apiBaseUrl: "http://localhost:4000",
  supabaseUrl: "",
  supabaseAnonKey: "",
  clerkPublishableKey: "",
  theme: "system",
  demoAccount: null,
};

let current: RuntimeConfig = {
  ...DEFAULT_CONFIG,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || DEFAULT_CONFIG.apiBaseUrl,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || DEFAULT_CONFIG.supabaseUrl,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_CONFIG.supabaseAnonKey,
  clerkPublishableKey:
    import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || DEFAULT_CONFIG.clerkPublishableKey,
};

export function getConfig(): RuntimeConfig {
  return current;
}

export function isAuthConfigured(): boolean {
  return current.supabaseUrl.length > 0 && current.supabaseAnonKey.length > 0;
}

/**
 * Reads the configuration the deployment published for the browser.
 *
 * The values are fetched instead of inlined so the same image can be promoted
 * between environments, and so a configuration change is never hidden by a
 * cached document.
 */
export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const base = import.meta.env.BASE_URL ?? "/";
    const response = await fetch(`${base}config.json`, { cache: "no-store" });
    if (!response.ok) return current;

    const payload = (await response.json()) as Partial<RuntimeConfig>;

    current = {
      apiBaseUrl: payload.apiBaseUrl || current.apiBaseUrl,
      supabaseUrl: payload.supabaseUrl || current.supabaseUrl,
      supabaseAnonKey: payload.supabaseAnonKey || current.supabaseAnonKey,
      clerkPublishableKey: payload.clerkPublishableKey || current.clerkPublishableKey,
      theme: payload.theme || current.theme,
      demoAccount: payload.demoAccount ?? current.demoAccount,
    };
  } catch {
    return current;
  }

  return current;
}
