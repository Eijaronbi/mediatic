import { afterEach, describe, expect, it } from "vitest";
import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http";
import { httpRequest } from "@mediatic/integrations";
import { IntegrationError } from "@mediatic/shared";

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

async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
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

describe("http request bodies", () => {
  it("sends a urlencoded body verbatim without JSON quoting", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    });

    await httpRequest({
      method: "POST",
      url: `${server.url}/oauth/token`,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=authorization_code&code=abc",
    });

    expect(server.requests).toHaveLength(1);
    const received = firstRequest(server);
    expect(received.method).toBe("POST");
    expect(received.url).toBe("/oauth/token");
    expect(received.headers["content-type"]).toBe("application/x-www-form-urlencoded");
    expect(received.body).toBe("grant_type=authorization_code&code=abc");
    expect(received.body.startsWith('"')).toBe(false);
  });

  it("sends a JSON body with a JSON content type", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    });

    await httpRequest({
      method: "POST",
      url: `${server.url}/publish`,
      body: { message: "hello", count: 2 },
    });

    expect(server.requests).toHaveLength(1);
    const received = firstRequest(server);
    expect(received.headers["content-type"]).toBe("application/json");
    expect(received.body).toBe('{"message":"hello","count":2}');
  });
});

describe("http failure handling", () => {
  it("does not follow a redirect from the token endpoint", async () => {
    const target = await startStubServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ access_token: "leaked-token" }));
    });

    const origin = await startStubServer((_request, response) => {
      response.writeHead(307, { Location: `${target.url}/stolen` });
      response.end();
    });

    const captured = await captureError(() =>
      httpRequest(
        {
          method: "POST",
          url: `${origin.url}/oauth/token`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "grant_type=authorization_code&code=abc",
        },
        { retries: 0, redirect: "manual" },
      ),
    );

    expect(captured).toBeInstanceOf(IntegrationError);
    expect(captured instanceof Error ? captured.message : "").toMatch(/redirect/);
    expect(origin.requests).toHaveLength(1);
    expect(target.requests).toHaveLength(0);
  });

  it("does not retry a token call", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "server_error" }));
    });

    const captured = await captureError(() =>
      httpRequest(
        {
          method: "POST",
          url: `${server.url}/oauth/token`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "grant_type=authorization_code&code=abc",
        },
        { retries: 0 },
      ),
    );

    expect(captured).toBeInstanceOf(IntegrationError);
    expect(server.requests).toHaveLength(1);
  });

  it("keeps a provider error message short and single line", async () => {
    const server = await startStubServer((_request, response) => {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          error: { message: `first line\nsecond line\r\n${"x".repeat(400)}` },
        }),
      );
    });

    const captured = await captureError(() =>
      httpRequest({
        method: "POST",
        url: `${server.url}/oauth/token`,
        body: "code=abc",
      }),
    );

    expect(captured).toBeInstanceOf(IntegrationError);
    const message = captured instanceof Error ? captured.message : "";
    expect(message).toContain("first line second line");
    expect(message).not.toContain("\n");
    expect(message).not.toContain("\r");
    expect(message.length).toBeLessThanOrEqual(230);
  });
});
