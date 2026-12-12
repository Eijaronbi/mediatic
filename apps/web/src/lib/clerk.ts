import { getConfig } from "./config";

const SESSION_KEY = "mediatic.session";

export interface MediaticSession {
  accessToken: string;
  expiresIn: number;
  user: { id: string; email: string; name: string | null };
  tenantId: string;
  tenants: Array<{ id: string; name: string; slug: string; role: string }>;
}

export interface SessionExchangeError {
  message: string;
}

/**
 * Whether this deployment signs people in with Clerk.
 *
 * A deployment without a Clerk key keeps the original email and password
 * form, so the console still works when the identity provider is not set up.
 */
export function isClerkConfigured(): boolean {
  return getConfig().clerkPublishableKey.trim().startsWith("pk_");
}

export function readStoredSession(): MediaticSession | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MediaticSession;
    return typeof parsed.accessToken === "string" && parsed.accessToken.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function storeSession(session: MediaticSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

/**
 * Trades the Clerk session token for a Mediatic session.
 *
 * Clerk proves who the person is. The API answers with the token it expects
 * on every other call, so the rest of the app never has to know about Clerk.
 */
export async function exchangeClerkToken(token: string): Promise<MediaticSession> {
  const response = await fetch(`${getConfig().apiBaseUrl}/v1/auth/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });

  const text = await response.text();
  let payload: unknown = null;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const error = (payload as { error?: { message?: string } } | null)?.error;
    throw new Error(error?.message ?? `Sign-in failed with status ${response.status}`);
  }

  return payload as MediaticSession;
}

/**
 * Turns a failed sign-in into something the person can act on.
 *
 * The most common cause is a deployment where the API and the browser do not
 * agree on where the sign-in happens, so the message names the dependency.
 */
export function describeSessionError(message: string): string {
  const text = message.toLowerCase();

  if (text.includes("fetch") || text.includes("network")) {
    return "We could not reach Mediatic. Check your connection and try again.";
  }

  if (text.includes("not configured") || text.includes("not set up")) {
    return "Sign-in is not ready on this deployment yet. Ask the workspace owner to finish it.";
  }

  if (text.includes("expired") || text.includes("invalid")) {
    return "That sign-in link has expired. Please sign in again.";
  }

  return message;
}
