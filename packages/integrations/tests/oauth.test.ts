import { afterEach, describe, expect, it } from "vitest";
import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http";
import {
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  GOOGLE_ADS_DESCRIPTOR,
  hashState,
  META_DESCRIPTOR,
  REDDIT_DESCRIPTOR,
  refreshOAuthToken,
  WHATSAPP_DESCRIPTOR,
  X_DESCRIPTOR,
} from "@mediatic/integrations";
import type { OAuthDescriptor, PlatformDescriptor } from "@mediatic/integrations";
import { loadConfig } from "@mediatic/config";
import type { AppConfig } from "@mediatic/config";
import { AppError } from "@mediatic/shared";

interface RecordedRequest {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

interface StubServer {
  url: string;
  requests: RecordedRequest[];
  close(): Promise<void>;
}

const openServers: StubServer[] = [];
const redirectUri = "https://api.example.com/v1/integrations/oauth/callback";

const baseEnv: NodeJS.ProcessEnv = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};

function config(overrides: NodeJS.ProcessEnv = {}): AppConfig {
  return loadConfig({ ...baseEnv, ...overrides });
}

async function startStubServer(
  respond: (request: RecordedRequest, response: ServerResponse) => void,
): Promise<StubServer> {
  const requests: RecordedRequest[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    request.on("end", () => {
      const recorded: RecordedRequest = {
        method: request.method ?? "",
        url: request.url ?? "",
        headers: request.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      };
      requests.push(recorded);
      respond(recorded, response);
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("the stub server did not bind to a tcp port");
  }

  const stub: StubServer = {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    },
  };

  openServers.push(stub);
  return stub;
}

function firstRequest(server: StubServer): RecordedRequest {
  const request = server.requests[0];
  if (!request) throw new Error("the stub server received no request");
  return request;
}

function oauthOf(descriptor: PlatformDescriptor): OAuthDescriptor {
  const oauth = descriptor.oauth;
  if (!oauth) throw new Error(`the ${descriptor.provider} descriptor has no oauth configuration`);
  return oauth;
}

function withTokenUrl(descriptor: PlatformDescriptor, tokenUrl: string): PlatformDescriptor {
  return { ...descriptor, oauth: { ...oauthOf(descriptor), tokenUrl } };
}

function captureError(action: () => unknown): unknown {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
}

afterEach(async () => {
  while (openServers.length > 0) {
    const server = openServers.pop();
    if (server) await server.close();
  }
});

describe("authorization url", () => {
  it("builds an authorization URL with state, redirect_uri, scopes and the S256 challenge", () => {
    const appConfig = config({ META_APP_ID: "meta-app-id", META_APP_SECRET: "meta-app-secret" });
    const oauth = oauthOf(META_DESCRIPTOR);

    const url = new URL(
      buildAuthorizationUrl(META_DESCRIPTOR, appConfig, {
        state: "state-value",
        redirectUri,
      }),
    );

    expect(url.host).toBe("www.facebook.com");
    expect(url.pathname).toBe("/v21.0/dialog/oauth");
    expect(url.searchParams.get("client_id")).toBe("meta-app-id");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe(redirectUri);
    expect(url.searchParams.get("state")).toBe("state-value");
    expect(url.searchParams.get("scope")).toBe(oauth.scopes.join(" "));
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("client_secret")).toBeNull();
    expect(url.toString()).not.toContain("meta-app-secret");

    const pkceDescriptor: PlatformDescriptor = {
      ...META_DESCRIPTOR,
      oauth: { ...oauth, pkce: true },
    };

    const pkceUrl = new URL(
      buildAuthorizationUrl(pkceDescriptor, appConfig, {
        state: "state-value",
        redirectUri,
        codeChallenge: "challenge-value",
      }),
    );

    expect(pkceUrl.searchParams.get("code_challenge")).toBe("challenge-value");
    expect(pkceUrl.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("throws a configuration error naming the missing environment variables when the client is not configured", () => {
    const captured = captureError(() =>
      buildAuthorizationUrl(META_DESCRIPTOR, config(), {
        state: "state-value",
        redirectUri,
      }),
    );

    expect(captured).toBeInstanceOf(AppError);
    if (!(captured instanceof AppError)) throw new Error("expected a configuration error");
    expect(captured.code).toBe("CONFIGURATION_ERROR");
    expect(captured.message).toContain("META_APP_ID");
    expect(captured.message).toContain("META_APP_SECRET");
  });

  it("refuses to build an authorization URL for a provider without an OAuth descriptor", () => {
    const captured = captureError(() =>
      buildAuthorizationUrl(WHATSAPP_DESCRIPTOR, config(), {
        state: "state-value",
        redirectUri,
      }),
    );

    expect(captured).toBeInstanceOf(AppError);
    if (!(captured instanceof AppError)) throw new Error("expected an unsupported provider error");
    expect(captured.code).toBe("NOT_IMPLEMENTED");
    expect(captured.message).toContain("does not support OAuth authorization");
  });
});

describe("token exchange", () => {
  it("posts grant_type=authorization_code with the code, redirect_uri and client_secret", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ access_token: "meta-access-token", token_type: "bearer" }));
    });

    const descriptor = withTokenUrl(META_DESCRIPTOR, `${server.url}/oauth/access_token`);

    const tokens = await exchangeAuthorizationCode(
      descriptor,
      config({ META_APP_ID: "meta-app-id", META_APP_SECRET: "meta-app-secret" }),
      { code: "auth-code", redirectUri },
    );

    expect(tokens.accessToken).toBe("meta-access-token");

    const received = firstRequest(server);
    expect(received.method).toBe("POST");
    expect(received.headers["content-type"]).toBe("application/x-www-form-urlencoded");

    const form = new URLSearchParams(received.body);
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("auth-code");
    expect(form.get("redirect_uri")).toBe(redirectUri);
    expect(form.get("client_id")).toBe("meta-app-id");
    expect(form.get("client_secret")).toBe("meta-app-secret");
  });

  it("sends the PKCE code_verifier for a provider that uses PKCE", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ access_token: "x-access-token", token_type: "bearer" }));
    });

    expect(oauthOf(X_DESCRIPTOR).pkce).toBe(true);

    const descriptor = withTokenUrl(X_DESCRIPTOR, `${server.url}/oauth2/token`);

    await exchangeAuthorizationCode(
      descriptor,
      config({ X_API_KEY: "x-api-key", X_API_SECRET: "x-api-secret" }),
      { code: "x-auth-code", redirectUri, codeVerifier: "pkce-verifier-value" },
    );

    const form = new URLSearchParams(firstRequest(server).body);
    expect(form.get("code_verifier")).toBe("pkce-verifier-value");
    expect(form.get("grant_type")).toBe("authorization_code");
  });

  it("uses Basic auth for a provider with tokenAuth basic and omits client_id and client_secret from the body", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ access_token: "reddit-access-token", token_type: "bearer" }));
    });

    expect(oauthOf(REDDIT_DESCRIPTOR).tokenAuth).toBe("basic");

    const descriptor = withTokenUrl(REDDIT_DESCRIPTOR, `${server.url}/api/v1/access_token`);

    await exchangeAuthorizationCode(
      descriptor,
      config({ REDDIT_CLIENT_ID: "reddit-client-id", REDDIT_CLIENT_SECRET: "reddit-client-secret" }),
      { code: "reddit-auth-code", redirectUri },
    );

    const received = firstRequest(server);
    const expected = Buffer.from("reddit-client-id:reddit-client-secret", "utf8").toString("base64");
    expect(received.headers.authorization).toBe(`Basic ${expected}`);

    const form = new URLSearchParams(received.body);
    expect(form.get("client_id")).toBeNull();
    expect(form.get("client_secret")).toBeNull();
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("reddit-auth-code");
    expect(received.body).not.toContain("reddit-client-secret");
  });

  it("carries the previous refresh token forward when the provider omits one", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ access_token: "refreshed-access-token", expires_in: 3600 }));
    });

    const descriptor = withTokenUrl(GOOGLE_ADS_DESCRIPTOR, `${server.url}/token`);

    const tokens = await refreshOAuthToken(
      descriptor,
      config({ GOOGLE_OAUTH_CLIENT_ID: "google-client-id", GOOGLE_OAUTH_CLIENT_SECRET: "google-client-secret" }),
      "previous-refresh-token",
    );

    expect(tokens.accessToken).toBe("refreshed-access-token");
    expect(tokens.refreshToken).toBe("previous-refresh-token");

    const form = new URLSearchParams(firstRequest(server).body);
    expect(form.get("grant_type")).toBe("refresh_token");
    expect(form.get("refresh_token")).toBe("previous-refresh-token");
  });
});

describe("oauth state", () => {
  it("hashes the state so the raw state is never stored", () => {
    const state = "raw-state-value";
    const hash = hashState(state);

    expect(hash).not.toBe(state);
    expect(hash).not.toContain(state);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashState(state)).toBe(hash);
    expect(hashState("another-raw-state")).not.toBe(hash);
  });
});
