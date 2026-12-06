import { describe, expect, it, vi } from "vitest";
import {
  PRODUCTION_BLOG_WEBSITE_ID,
  runUmamiProxySmoke,
} from "../../scripts/smoke-umami-proxy.mjs";
import { UMAMI } from "../../src/config/umami";

const TEST_WEBSITE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function makeValidFetchMock() {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);

    if (url.endsWith("/p/v.js")) {
      return new Response('(()=>{const e="/e.json";})();', {
        status: 200,
        headers: { "content-type": "application/javascript; charset=utf-8" },
      });
    }

    const headers = new Headers(init?.headers);
    if (headers.get("content-type") === "text/plain") {
      return new Response(JSON.stringify({ error: "Unsupported Media Type" }), {
        status: 415,
        headers: { "cache-control": "no-store" },
      });
    }

    return new Response(
      JSON.stringify({
        cache: headers.get("x-umami-cache") ? "token-2" : "token-1",
        sessionId: "smoke-session-1",
        visitId: "smoke-visit-1",
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
      }
    );
  });
}

describe("smoke-umami-proxy", () => {
  it("keeps PRODUCTION_BLOG_WEBSITE_ID aligned with UMAMI.websiteId", () => {
    expect(PRODUCTION_BLOG_WEBSITE_ID).toBe(UMAMI.websiteId);
  });

  it("verifies /p/v.js, 415 probe, real upstream collection, and follow-up request with x-umami-cache", async () => {
    const fetchMock = makeValidFetchMock();

    const summary = await runUmamiProxySmoke({
      previewUrl: "https://preview.example.com",
      smokeWebsiteId: TEST_WEBSITE_ID,
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(summary.upstreamCollect).toEqual({
      url: "https://preview.example.com/p/e.json",
      websiteId: TEST_WEBSITE_ID,
      firstStatus: 200,
      secondStatus: 200,
      cacheTokenLength: "token-1".length,
      sessionConsistent: true,
      hasVisitId: true,
    });

    const fourthHeaders = new Headers(fetchMock.mock.calls[3][1]?.headers);
    expect(fourthHeaders.get("x-umami-cache")).toBe("token-1");
    expect(fourthHeaders.get("x-umami-website-id")).toBe(TEST_WEBSITE_ID);
  });

  it("rejects the production blog website ID and invalid UUIDs", async () => {
    const fetchMock = makeValidFetchMock();

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: UMAMI.websiteId,
        fetchImpl: fetchMock,
      })
    ).rejects.toThrow("dedicated test website UUID");

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: "not-a-uuid",
        fetchImpl: fetchMock,
      })
    ).rejects.toThrow("valid Umami website UUID");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails with a clear message when blog returns 503 or upstream Umami returns 403", async () => {
    const blog503Fetch = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input).endsWith("/p/v.js")) {
        return new Response('"/e.json"', {
          status: 200,
          headers: { "content-type": "application/javascript" },
        });
      }
      void init;
      return new Response(JSON.stringify({ error: "misconfigured" }), {
        status: 503,
      });
    });

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: TEST_WEBSITE_ID,
        fetchImpl: blog503Fetch,
      })
    ).rejects.toThrow("503");

    const upstream403Fetch = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input).endsWith("/p/v.js")) {
        return new Response('"/e.json"', {
          status: 200,
          headers: { "content-type": "application/javascript" },
        });
      }
      if (new Headers(init?.headers).get("content-type") === "text/plain") {
        return new Response("{}", { status: 415 });
      }
      return new Response(JSON.stringify({ error: { status: 403 } }), {
        status: 403,
      });
    });

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: TEST_WEBSITE_ID,
        fetchImpl: upstream403Fetch,
      })
    ).rejects.toThrow("403");
  });

  it("rejects bot short-circuit responses and inconsistent sessionId across consecutive requests", async () => {
    const botFetch = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input).endsWith("/p/v.js")) {
        return new Response('"/e.json"', {
          status: 200,
          headers: { "content-type": "application/javascript" },
        });
      }
      if (new Headers(init?.headers).get("content-type") === "text/plain") {
        return new Response("{}", { status: 415 });
      }
      return new Response(JSON.stringify({ beep: "boop" }), {
        status: 200,
        headers: { "cache-control": "no-store" },
      });
    });

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: TEST_WEBSITE_ID,
        fetchImpl: botFetch,
      })
    ).rejects.toThrow("short-circuited as bot");

    const mismatchFetch = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input).endsWith("/p/v.js")) {
        return new Response('"/e.json"', {
          status: 200,
          headers: { "content-type": "application/javascript" },
        });
      }
      const headers = new Headers(init?.headers);
      if (headers.get("content-type") === "text/plain") {
        return new Response("{}", { status: 415 });
      }
      return new Response(
        JSON.stringify({
          cache: "tok",
          sessionId: headers.get("x-umami-cache") ? "session-2" : "session-1",
          visitId: "visit-1",
        }),
        {
          status: 200,
          headers: { "cache-control": "no-store" },
        }
      );
    });

    await expect(
      runUmamiProxySmoke({
        previewUrl: "https://preview.example.com",
        smokeWebsiteId: TEST_WEBSITE_ID,
        fetchImpl: mismatchFetch,
      })
    ).rejects.toThrow(
      "consistent sessionId across consecutive proxied requests"
    );
  });
});
