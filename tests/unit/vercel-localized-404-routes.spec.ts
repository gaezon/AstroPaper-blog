import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyLocalized404Routes,
  applyArticleViewsRewrite,
  applyTrackerScriptRewrite,
  applyHtmlDocumentCache,
  applySecurityHeaders,
  applyVercelRoutesConfig,
  encodeNonAsciiRedirects,
  ARTICLE_VIEWS_REWRITE_ROUTE,
  TRACKER_SCRIPT_REWRITE_ROUTE,
  HTML_DOCUMENT_CACHE_ROUTE,
  HTML_DOCUMENT_CACHE_PATH_PATTERN,
  LOCALIZED_NOT_FOUND_ROUTES,
  SECURITY_HEADERS_ROUTE,
} from "../../scripts/apply-vercel-routes";

const astroCacheRoute = {
  src: "^/_astro(?:/(.*))$",
  headers: {
    "cache-control": "public, max-age=31536000, immutable",
  },
  continue: true,
};

describe("applyLocalized404Routes", () => {
  it("inserts the English 404 route before the default fallback", () => {
    const config = {
      version: 3,
      routes: [
        { handle: "filesystem" },
        {
          src: "^/_astro/(.*)$",
          headers: {
            "cache-control": "public, max-age=31536000, immutable",
          },
          continue: true,
        },
        { src: "^/.*$", dest: "/404.html", status: 404 },
      ],
    };

    expect(applyLocalized404Routes(config).routes).toEqual([
      { handle: "filesystem" },
      {
        src: "^/_astro/(.*)$",
        headers: {
          "cache-control": "public, max-age=31536000, immutable",
        },
        continue: true,
      },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("stays idempotent when routes are already patched", () => {
    const config = {
      version: 3,
      routes: [{ handle: "filesystem" }, ...LOCALIZED_NOT_FOUND_ROUTES],
    };

    expect(applyLocalized404Routes(config).routes).toEqual(config.routes);
  });
});

describe("applySecurityHeaders", () => {
  it("prepends SECURITY_HEADERS_ROUTE when absent", () => {
    const config = {
      version: 3,
      routes: [{ handle: "filesystem" }],
    };

    expect(applySecurityHeaders(config).routes).toEqual([
      SECURITY_HEADERS_ROUTE,
      { handle: "filesystem" },
    ]);
  });

  it("upgrades legacy routes missing Link while preserving extra platform headers", () => {
    const legacyRoute = {
      src: "^/(.*)$",
      continue: true,
      headers: {
        ...Object.fromEntries(
          Object.entries(SECURITY_HEADERS_ROUTE.headers).filter(
            ([key]) => key !== "Link"
          )
        ),
        "x-platform-header": "keep-me",
      },
    };

    expect(
      applySecurityHeaders({
        version: 3,
        routes: [legacyRoute, { handle: "filesystem" }],
      }).routes
    ).toEqual([
      {
        ...SECURITY_HEADERS_ROUTE,
        headers: {
          "x-platform-header": "keep-me",
          ...SECURITY_HEADERS_ROUTE.headers,
        },
      },
      { handle: "filesystem" },
    ]);
  });

  it("deduplicates case-variant security headers when upgrading", () => {
    const lowercasedRoute = {
      src: "^/(.*)$",
      continue: true,
      headers: {
        ...Object.fromEntries(
          Object.entries(SECURITY_HEADERS_ROUTE.headers).map(([key, value]) => [
            key.toLowerCase(),
            value,
          ])
        ),
        "x-extra-header": "preserved",
      },
    };

    expect(
      applySecurityHeaders({
        version: 3,
        routes: [lowercasedRoute, { handle: "filesystem" }],
      }).routes
    ).toEqual([
      {
        ...SECURITY_HEADERS_ROUTE,
        headers: {
          "x-extra-header": "preserved",
          ...SECURITY_HEADERS_ROUTE.headers,
        },
      },
      { handle: "filesystem" },
    ]);
  });
});

describe("applyHtmlDocumentCache", () => {
  it("inserts the HTML cache route before filesystem handling", () => {
    const config = {
      version: 3,
      routes: [{ handle: "filesystem" }, ...LOCALIZED_NOT_FOUND_ROUTES],
    };

    expect(applyHtmlDocumentCache(config).routes).toEqual([
      HTML_DOCUMENT_CACHE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("stays idempotent when the HTML cache route is already present", () => {
    const config = {
      version: 3,
      routes: [HTML_DOCUMENT_CACHE_ROUTE, { handle: "filesystem" }],
    };

    expect(applyHtmlDocumentCache(config).routes).toEqual(config.routes);
  });

  it("keeps browsers on max-age=0 without SWR and SWR only on CDN headers", () => {
    expect(HTML_DOCUMENT_CACHE_ROUTE.headers["Cache-Control"]).toBe(
      "public, max-age=0, must-revalidate"
    );
    expect(HTML_DOCUMENT_CACHE_ROUTE.headers["Cache-Control"]).not.toContain(
      "stale-while-revalidate"
    );
    expect(HTML_DOCUMENT_CACHE_ROUTE.headers["CDN-Cache-Control"]).toBe(
      "public, s-maxage=600, stale-while-revalidate=86400"
    );
    expect(HTML_DOCUMENT_CACHE_ROUTE.headers["Vercel-CDN-Cache-Control"]).toBe(
      "public, s-maxage=600, stale-while-revalidate=86400"
    );
  });

  it.each([
    "/",
    "/en/",
    "/about/",
    "/posts/",
    "/posts/2/",
    "/posts/hoarder-app-replace-cubox/",
    "/en/posts/self-host-hoarder-replace-cubox/",
    "/tags/selfhost/",
    "/search/",
    "/en/404/",
    "/translation-not-found/",
  ])("matches HTML document URL %s", pathname => {
    expect(HTML_DOCUMENT_CACHE_PATH_PATTERN.test(pathname)).toBe(true);
  });

  it.each([
    "/rss.xml",
    "/rss.en.xml",
    "/sitemap-index.xml",
    "/favicon.svg",
    "/og-site.png",
    "/ads.txt",
    "/index.md",
    "/llms.txt",
    "/llms-full.txt",
    "/robots.txt",
    "/og.png",
    "/en/og.png",
    "/posts/hoarder-app-replace-cubox/index.png/",
    "/_astro/dummy-logo.BkuKyzzX.svg",
    "/api/article-views/",
    "/p/v.js",
    "/p/e.json",
    "/pagefind/pagefind.js",
    "/pagefind/",
    "/twikoo/owo.json",
  ])("does not match non-document URL %s", pathname => {
    expect(HTML_DOCUMENT_CACHE_PATH_PATTERN.test(pathname)).toBe(false);
  });
});

describe("applyArticleViewsRewrite", () => {
  it("inserts the article views proxy before filesystem handling", () => {
    const config = {
      version: 3,
      routes: [{ handle: "filesystem" }, ...LOCALIZED_NOT_FOUND_ROUTES],
    };

    expect(applyArticleViewsRewrite(config).routes).toEqual([
      ARTICLE_VIEWS_REWRITE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("stays idempotent when the proxy route is already present", () => {
    const config = {
      version: 3,
      routes: [ARTICLE_VIEWS_REWRITE_ROUTE, { handle: "filesystem" }],
    };

    expect(applyArticleViewsRewrite(config).routes).toEqual(config.routes);
  });

  it("matches the CDN-Cache-Control value in vercel.json to prevent silent config drift", () => {
    type VercelJsonHeader = { key: string; value: string };
    type VercelJsonHeaderRule = { source: string; headers: VercelJsonHeader[] };
    type VercelJson = { headers?: VercelJsonHeaderRule[] };

    const vercelJson = JSON.parse(
      readFileSync(resolve(__dirname, "../../vercel.json"), "utf8")
    ) as VercelJson;

    const articleViewsRule = vercelJson.headers?.find(
      rule => rule.source === "/api/article-views/"
    );
    const cdnHeader = articleViewsRule?.headers.find(
      h => h.key === "CDN-Cache-Control"
    );

    expect(cdnHeader?.value).toBeDefined();
    expect(cdnHeader?.value).toBe(
      ARTICLE_VIEWS_REWRITE_ROUTE.headers["CDN-Cache-Control"]
    );
  });
});

describe("applyTrackerScriptRewrite", () => {
  it("inserts the tracker script proxy before filesystem handling", () => {
    const config = {
      version: 3,
      routes: [{ handle: "filesystem" }, ...LOCALIZED_NOT_FOUND_ROUTES],
    };

    expect(applyTrackerScriptRewrite(config).routes).toEqual([
      TRACKER_SCRIPT_REWRITE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("stays idempotent when the tracker proxy route is already present", () => {
    const config = {
      version: 3,
      routes: [TRACKER_SCRIPT_REWRITE_ROUTE, { handle: "filesystem" }],
    };

    expect(applyTrackerScriptRewrite(config).routes).toEqual(config.routes);
  });

  it("matches the /p/v.js rewrite and headers in vercel.json to prevent silent config drift", () => {
    type VercelJsonRewrite = { source: string; destination: string };
    type VercelJsonHeader = { key: string; value: string };
    type VercelJsonHeaderRule = { source: string; headers: VercelJsonHeader[] };
    type VercelJson = {
      rewrites?: VercelJsonRewrite[];
      headers?: VercelJsonHeaderRule[];
    };

    const vercelJson = JSON.parse(
      readFileSync(resolve(__dirname, "../../vercel.json"), "utf8")
    ) as VercelJson;

    const trackerRewrite = vercelJson.rewrites?.find(
      rule => rule.source === "/p/v.js"
    );
    expect(trackerRewrite?.destination).toBe(TRACKER_SCRIPT_REWRITE_ROUTE.dest);

    const trackerHeaderRule = vercelJson.headers?.find(
      rule => rule.source === "/p/v.js"
    );
    const cacheHeader = trackerHeaderRule?.headers.find(
      h => h.key === "Cache-Control"
    );
    const cdnHeader = trackerHeaderRule?.headers.find(
      h => h.key === "CDN-Cache-Control"
    );

    expect(cacheHeader?.value).toBe(
      TRACKER_SCRIPT_REWRITE_ROUTE.headers["Cache-Control"]
    );
    expect(cdnHeader?.value).toBe(
      TRACKER_SCRIPT_REWRITE_ROUTE.headers["CDN-Cache-Control"]
    );
  });
});

describe("applyVercelRoutesConfig", () => {
  it("inserts security headers, caches HTML, proxies views and tracker, and localizes 404 routes", () => {
    const config = {
      version: 3,
      routes: [
        astroCacheRoute,
        { handle: "filesystem" },
        { src: "^/.*$", dest: "/404.html", status: 404 },
      ],
    };

    expect(applyVercelRoutesConfig(config).routes).toEqual([
      SECURITY_HEADERS_ROUTE,
      astroCacheRoute,
      HTML_DOCUMENT_CACHE_ROUTE,
      ARTICLE_VIEWS_REWRITE_ROUTE,
      TRACKER_SCRIPT_REWRITE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("stays idempotent when security headers and localized 404 routes are already patched", () => {
    const parsedSecurityHeadersRoute = JSON.parse(
      JSON.stringify(SECURITY_HEADERS_ROUTE)
    );
    const config = {
      version: 3,
      routes: [
        parsedSecurityHeadersRoute,
        astroCacheRoute,
        HTML_DOCUMENT_CACHE_ROUTE,
        ARTICLE_VIEWS_REWRITE_ROUTE,
        TRACKER_SCRIPT_REWRITE_ROUTE,
        { handle: "filesystem" },
        ...LOCALIZED_NOT_FOUND_ROUTES,
      ],
    };

    expect(applyVercelRoutesConfig(config).routes).toEqual(config.routes);
  });

  it("upgrades legacy security headers that are missing the discovery Link header", () => {
    const legacySecurityHeadersRoute = JSON.parse(
      JSON.stringify(SECURITY_HEADERS_ROUTE)
    );
    delete legacySecurityHeadersRoute.headers.Link;
    legacySecurityHeadersRoute.headers["x-extra-security-header"] =
      "preserved-by-platform";

    const config = {
      version: 3,
      routes: [
        legacySecurityHeadersRoute,
        { handle: "filesystem" },
        ...LOCALIZED_NOT_FOUND_ROUTES,
      ],
    };

    expect(applyVercelRoutesConfig(config).routes).toEqual([
      {
        ...SECURITY_HEADERS_ROUTE,
        headers: {
          "x-extra-security-header": "preserved-by-platform",
          ...SECURITY_HEADERS_ROUTE.headers,
        },
      },
      HTML_DOCUMENT_CACHE_ROUTE,
      ARTICLE_VIEWS_REWRITE_ROUTE,
      TRACKER_SCRIPT_REWRITE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });

  it("deduplicates serialized security headers and preserves extra headers", () => {
    const serializedSecurityHeadersRoute = JSON.parse(
      JSON.stringify(SECURITY_HEADERS_ROUTE)
    );
    serializedSecurityHeadersRoute.headers = Object.fromEntries(
      Object.entries(serializedSecurityHeadersRoute.headers).map(
        ([key, value]) => [key.toLowerCase(), value]
      )
    );
    serializedSecurityHeadersRoute.headers["x-extra-security-header"] =
      "preserved-by-platform";

    const config = {
      version: 3,
      routes: [
        serializedSecurityHeadersRoute,
        { handle: "filesystem" },
        ARTICLE_VIEWS_REWRITE_ROUTE,
        TRACKER_SCRIPT_REWRITE_ROUTE,
        ...LOCALIZED_NOT_FOUND_ROUTES,
      ],
    };

    expect(applyVercelRoutesConfig(config).routes).toEqual([
      {
        ...SECURITY_HEADERS_ROUTE,
        headers: {
          "x-extra-security-header": "preserved-by-platform",
          ...SECURITY_HEADERS_ROUTE.headers,
        },
      },
      HTML_DOCUMENT_CACHE_ROUTE,
      ARTICLE_VIEWS_REWRITE_ROUTE,
      TRACKER_SCRIPT_REWRITE_ROUTE,
      { handle: "filesystem" },
      ...LOCALIZED_NOT_FOUND_ROUTES,
    ]);
  });
});

describe("encodeNonAsciiRedirects", () => {
  const astroRedirect = {
    src: "^/tags/青龙面板/$",
    headers: { Location: "/tags/自托管/" },
    status: 301,
  };

  it("accepts literal and percent-encoded sources and encodes the target", () => {
    const [route] = encodeNonAsciiRedirects({
      version: 3,
      routes: [astroRedirect],
    }).routes;

    expect(route.headers?.Location).toBe("/tags/%E8%87%AA%E6%89%98%E7%AE%A1/");
    const pattern = new RegExp(route.src ?? "");
    expect(pattern.test("/tags/青龙面板/")).toBe(true);
    expect(pattern.test("/tags/%E9%9D%92%E9%BE%99%E9%9D%A2%E6%9D%BF/")).toBe(
      true
    );
    expect(pattern.test("/tags/other/")).toBe(false);
  });

  it("leaves ASCII redirects and non-redirect routes untouched", () => {
    const asciiRedirect = {
      src: "^/en/tags/automation/$",
      headers: { Location: "/en/tags/productivity/" },
      status: 301,
    };
    const config = {
      version: 3,
      routes: [asciiRedirect, SECURITY_HEADERS_ROUTE, { handle: "filesystem" }],
    };

    expect(encodeNonAsciiRedirects(config).routes).toEqual(config.routes);
  });

  it("is idempotent", () => {
    const once = encodeNonAsciiRedirects({
      version: 3,
      routes: [astroRedirect],
    });
    expect(encodeNonAsciiRedirects(once)).toEqual(once);
  });
});
