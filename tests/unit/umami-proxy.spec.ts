import { describe, expect, it, vi } from "vitest";
import { UMAMI } from "../../src/config/umami";
import {
  forwardUmamiCollectRequest,
  MAX_UMAMI_COLLECT_BODY_BYTES,
  UMAMI_PROXY_CITY_HEADER,
  UMAMI_PROXY_COUNTRY_HEADER,
  UMAMI_PROXY_IP_HEADER,
  UMAMI_PROXY_REGION_HEADER,
  UMAMI_PROXY_SECRET_HEADER,
} from "../../src/utils/umami-proxy";

const VALID_BODY = JSON.stringify({
  type: "event",
  payload: { website: UMAMI.websiteId, url: "/posts/hello/" },
});

const DEFAULT_SECRET = "test-proxy-secret";

function makeStreamRequest(
  stream: ReadableStream<Uint8Array>,
  headers: Record<string, string> = {}
): Request {
  return new Request("https://blog.gaazeon.com/p/e.json", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: stream,
    duplex: "half",
  } as RequestInit);
}

describe("forwardUmamiCollectRequest", () => {
  it("fails closed with 503 when proxySecret is missing or whitespace", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    for (const proxySecret of [undefined, "", "   "]) {
      const request = new Request("https://blog.gaazeon.com/p/e.json", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: VALID_BODY,
      });

      const response = await forwardUmamiCollectRequest(request, {
        proxySecret,
        fetchImpl: fetchMock,
      });

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({
        error: "Analytics proxy misconfigured",
      });
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards valid JSON payload with allowlisted headers and returns upstream response", async () => {
    let capturedUrl: string | URL | Request | undefined;
    let capturedInit: RequestInit | undefined;

    const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return new Response(JSON.stringify({ cache: "tok", sessionId: "s1" }), {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
      });
    });

    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Mozilla/5.0",
        "accept-language": "zh-CN",
        "x-umami-website-id": UMAMI.websiteId,
        "x-umami-hostname": "blog.gaazeon.com",
        "x-umami-cache": "prev-cache",
        cookie: "session=should-not-forward",
        authorization: "Bearer should-not-forward",
      },
      body: VALID_BODY,
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(capturedUrl).toBe(`${UMAMI.origin}${UMAMI.collectUpstreamPath}`);
    expect(capturedInit?.method).toBe("POST");
    expect(capturedInit?.body).toBe(VALID_BODY);

    const sentHeaders = new Headers(capturedInit?.headers);
    expect(sentHeaders.get("content-type")).toBe("application/json");
    expect(sentHeaders.get("user-agent")).toBe("Mozilla/5.0");
    expect(sentHeaders.get("accept-language")).toBe("zh-CN");
    expect(sentHeaders.get("x-umami-website-id")).toBe(UMAMI.websiteId);
    expect(sentHeaders.get("x-umami-hostname")).toBe("blog.gaazeon.com");
    expect(sentHeaders.get("x-umami-cache")).toBe("prev-cache");
    expect(sentHeaders.get(UMAMI_PROXY_SECRET_HEADER)).toBe(DEFAULT_SECRET);
    expect(sentHeaders.has("cookie")).toBe(false);
    expect(sentHeaders.has("authorization")).toBe(false);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe(
      "application/json; charset=utf-8"
    );
    expect(await response.json()).toEqual({ cache: "tok", sessionId: "s1" });
  });

  it("attaches first-hop IP (preferring x-real-ip) and geo headers when secret is set", async () => {
    let sentHeaders = new Headers();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      sentHeaders = new Headers(init?.headers);
      return new Response("{}", { status: 200 });
    });

    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-real-ip": "203.0.113.5",
        "x-forwarded-for": "198.51.100.1, 10.0.0.1",
        "x-vercel-ip-country": "CN",
        "x-vercel-ip-country-region": "SH",
        "x-vercel-ip-city": "Shanghai",
      },
      body: VALID_BODY,
    });

    await forwardUmamiCollectRequest(request, {
      proxySecret: "my-secret",
      fetchImpl: fetchMock,
    });

    expect(sentHeaders.get(UMAMI_PROXY_SECRET_HEADER)).toBe("my-secret");
    expect(sentHeaders.get(UMAMI_PROXY_IP_HEADER)).toBe("203.0.113.5");
    expect(sentHeaders.get(UMAMI_PROXY_COUNTRY_HEADER)).toBe("CN");
    expect(sentHeaders.get(UMAMI_PROXY_REGION_HEADER)).toBe("SH");
    expect(sentHeaders.get(UMAMI_PROXY_CITY_HEADER)).toBe("Shanghai");
  });

  it("falls back to the first x-forwarded-for entry when x-real-ip is absent", async () => {
    let sentHeaders = new Headers();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      sentHeaders = new Headers(init?.headers);
      return new Response("{}", { status: 200 });
    });

    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": " 198.51.100.42 , 10.0.0.1 ",
      },
      body: VALID_BODY,
    });

    await forwardUmamiCollectRequest(request, {
      proxySecret: "my-secret",
      fetchImpl: fetchMock,
    });

    expect(sentHeaders.get(UMAMI_PROXY_IP_HEADER)).toBe("198.51.100.42");
  });

  it("strips spoofed incoming x-umami-proxy-* headers whether requireProxySecret is false or true", async () => {
    let sentHeaders = new Headers();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      sentHeaders = new Headers(init?.headers);
      return new Response("{}", { status: 200 });
    });

    const makeSpoofedRequest = () =>
      new Request("https://blog.gaazeon.com/p/e.json", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [UMAMI_PROXY_SECRET_HEADER]: "spoofed-secret",
          [UMAMI_PROXY_IP_HEADER]: "6.6.6.6",
          [UMAMI_PROXY_COUNTRY_HEADER]: "XX",
          [UMAMI_PROXY_REGION_HEADER]: "YY",
          [UMAMI_PROXY_CITY_HEADER]: "SpoofCity",
        },
        body: VALID_BODY,
      });

    await forwardUmamiCollectRequest(makeSpoofedRequest(), {
      requireProxySecret: false,
      fetchImpl: fetchMock,
    });

    expect(sentHeaders.has(UMAMI_PROXY_SECRET_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_IP_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_COUNTRY_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_REGION_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_CITY_HEADER)).toBe(false);

    await forwardUmamiCollectRequest(makeSpoofedRequest(), {
      proxySecret: "real-secret",
      fetchImpl: fetchMock,
    });

    expect(sentHeaders.get(UMAMI_PROXY_SECRET_HEADER)).toBe("real-secret");
    expect(sentHeaders.has(UMAMI_PROXY_IP_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_COUNTRY_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_REGION_HEADER)).toBe(false);
    expect(sentHeaders.has(UMAMI_PROXY_CITY_HEADER)).toBe(false);
  });

  it("rejects non-JSON content types with 415", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: VALID_BODY,
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(415);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects empty request bodies with 400", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "",
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a chunked stream of exactly 65536 bytes without Content-Length", async () => {
    const prefix = '{"pad":"';
    const suffix = '"}';
    const padLen = MAX_UMAMI_COLLECT_BODY_BYTES - prefix.length - suffix.length;
    const exactPayload = `${prefix}${"a".repeat(padLen)}${suffix}`;
    const bytes = new TextEncoder().encode(exactPayload);
    expect(bytes.byteLength).toBe(MAX_UMAMI_COLLECT_BODY_BYTES);

    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("{}", { status: 200 })
    );

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const half = Math.floor(bytes.byteLength / 2);
        controller.enqueue(bytes.subarray(0, half));
        controller.enqueue(bytes.subarray(half));
        controller.close();
      },
    });

    const response = await forwardUmamiCollectRequest(
      makeStreamRequest(stream),
      {
        proxySecret: DEFAULT_SECRET,
        fetchImpl: fetchMock,
      }
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("cancels chunked stream immediately with 413 when exceeding 65536 bytes without Content-Length", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    let pulledChunks = 0;
    let cancelled = false;

    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulledChunks += 1;
        // 3 chunks of 32 KiB: chunk 3 pushes total to 96 KiB (> 64 KiB)
        controller.enqueue(new Uint8Array(32_768).fill(97));
      },
      cancel() {
        cancelled = true;
      },
    });

    const response = await forwardUmamiCollectRequest(
      makeStreamRequest(stream),
      {
        proxySecret: DEFAULT_SECRET,
        fetchImpl: fetchMock,
      }
    );

    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(cancelled).toBe(true);
    expect(pulledChunks).toBeLessThanOrEqual(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects lying Content-Length header when streamed body exceeds 65536 bytes", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new Uint8Array(MAX_UMAMI_COLLECT_BODY_BYTES + 1).fill(97)
        );
        controller.close();
      },
    });

    const response = await forwardUmamiCollectRequest(
      makeStreamRequest(stream, { "content-length": "10" }),
      {
        proxySecret: DEFAULT_SECRET,
        fetchImpl: fetchMock,
      }
    );

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed Content-Length headers with 400", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": "abc",
      },
      body: VALID_BODY,
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 400 when request stream fails mid-read", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"type":'));
        controller.error(new Error("reset"));
      },
    });

    const response = await forwardUmamiCollectRequest(
      makeStreamRequest(stream),
      {
        proxySecret: DEFAULT_SECRET,
        fetchImpl: fetchMock,
      }
    );

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid UTF-8 bytes with 400", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0xff, 0xfe]));
        controller.close();
      },
    });

    const response = await forwardUmamiCollectRequest(
      makeStreamRequest(stream),
      {
        proxySecret: DEFAULT_SECRET,
        fetchImpl: fetchMock,
      }
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON syntax with 400", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad",
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 502 when upstream fetch fails", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new Error("network failure");
    });

    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: VALID_BODY,
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("propagates upstream 403 fail-closed rejection with no-store when Umami rejects proxy secret", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            error: { message: "Forbidden", code: "forbidden", status: 403 },
          }),
          {
            status: 403,
            headers: { "content-type": "application/json" },
          }
        )
    );

    const request = new Request("https://blog.gaazeon.com/p/e.json", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: VALID_BODY,
    });

    const response = await forwardUmamiCollectRequest(request, {
      proxySecret: DEFAULT_SECRET,
      fetchImpl: fetchMock,
    });

    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: { message: "Forbidden", code: "forbidden", status: 403 },
    });
  });
});
