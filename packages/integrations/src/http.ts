import { IntegrationError } from "@mediatic/shared";
import type { ExecuteOptions } from "./types.js";

export interface HttpRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, unknown>;
}

export interface HttpRequestOptions extends ExecuteOptions {
  /**
   * Redirect handling. Token endpoints are called with "manual" so an
   * authorization code or a client secret is never re-posted to another host.
   */
  redirect?: "follow" | "manual";
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export async function httpRequest<T>(
  request: HttpRequest,
  options: HttpRequestOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const retries = options.retries ?? 2;
  const maxAttempts = retries + 1;
  const rawBody = typeof request.body === "string";

  const url = new URL(request.url);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const response = await fetch(url, {
        method: request.method,
        headers: {
          Accept: "application/json",
          ...(request.body !== undefined && !rawBody
            ? { "Content-Type": "application/json" }
            : {}),
          ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
          ...request.headers,
        },
        body:
          request.body === undefined
            ? undefined
            : rawBody
              ? (request.body as string)
              : JSON.stringify(request.body),
        redirect: options.redirect ?? "follow",
        signal: controller.signal,
      });

      const text = await response.text();
      const payload = text ? safeParse(text) : null;

      if (response.ok) return payload as T;

      if (response.status >= 300 && response.status < 400) {
        throw new IntegrationError(
          "http",
          `${request.method} ${url.pathname} returned a redirect`,
          { details: { status: response.status }, retryable: false },
        );
      }

      const message = extractErrorMessage(payload) ?? `HTTP ${response.status}`;
      const retryable = RETRYABLE_STATUS.has(response.status);

      if (retryable && attempt < maxAttempts) {
        await sleep(backoffMs(attempt));
        continue;
      }

      throw new IntegrationError("http", `${request.method} ${url.pathname} failed: ${message}`, {
        details: { status: response.status },
        retryable,
      });
    } catch (error) {
      if (error instanceof IntegrationError) throw error;
      lastError = error;
      if (attempt < maxAttempts) {
        await sleep(backoffMs(attempt));
        continue;
      }
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    }
  }

  throw new IntegrationError(
    "http",
    lastError instanceof Error ? lastError.message : "Request failed",
    { cause: lastError },
  );
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Reads a provider error message.
 *
 * Only short, single-line text is kept: the message ends up in the connection
 * row and in the console, so it must never carry a response body that could
 * contain a token or a customer record.
 */
function extractErrorMessage(payload: unknown): string | undefined {
  if (typeof payload === "string") return sanitizeProviderText(payload);
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const error = record.error;
    if (typeof error === "string") return sanitizeProviderText(error);
    if (error && typeof error === "object") {
      const nested = error as Record<string, unknown>;
      if (typeof nested.message === "string") return sanitizeProviderText(nested.message);
      if (typeof nested.error_description === "string") {
        return sanitizeProviderText(nested.error_description);
      }
    }
    if (typeof record.error_description === "string") {
      return sanitizeProviderText(record.error_description);
    }
    if (typeof record.message === "string") return sanitizeProviderText(record.message);
    if (typeof record.error === "string") return sanitizeProviderText(record.error);
  }
  return undefined;
}

/** Keeps a provider message short, single line and free of control characters. */
export function sanitizeProviderText(value: string): string {
  return value
    .split("")
    .map((character) => (character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? " " : character))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

function backoffMs(attempt: number): number {
  const base = 300 * 2 ** (attempt - 1);
  const jitter = Math.floor(Math.random() * 200);
  return base + jitter;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
