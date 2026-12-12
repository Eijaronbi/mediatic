interface VercelRequest {
  method?: string;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (key: string, value: string) => void;
  json: (payload: unknown) => void;
}

function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Serves the browser runtime configuration for a Vercel deployment.
 *
 * The web app fetches `/config.json` at start-up and falls back to the values
 * inlined at build time. On Vercel the file does not exist, so the request is
 * rewritten to this function, which reads the deployment environment instead.
 */
export default function handler(request: VercelRequest, response: VercelResponse): void {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json; charset=utf-8");

  if (request.method && request.method !== "GET" && request.method !== "HEAD") {
    response.status(405).json({ error: "method_not_allowed" });
    return;
  }

  const demoEmail = readEnv("PUBLIC_DEMO_ACCOUNT_EMAIL");
  const demoPassword = readEnv("PUBLIC_DEMO_ACCOUNT_PASSWORD");

  response.status(200).json({
    apiBaseUrl: readEnv("PUBLIC_API_BASE_URL") || readEnv("VITE_API_BASE_URL"),
    supabaseUrl: readEnv("PUBLIC_SUPABASE_URL") || readEnv("VITE_SUPABASE_URL"),
    supabaseAnonKey: readEnv("PUBLIC_SUPABASE_ANON_KEY") || readEnv("VITE_SUPABASE_ANON_KEY"),
    clerkPublishableKey:
      readEnv("PUBLIC_CLERK_PUBLISHABLE_KEY") || readEnv("VITE_CLERK_PUBLISHABLE_KEY"),
    theme: readEnv("PUBLIC_THEME") || "system",
    demoAccount: demoEmail && demoPassword ? { email: demoEmail, password: demoPassword } : null,
  });
}
