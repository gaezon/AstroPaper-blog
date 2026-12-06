import { describe, expect, it } from "vitest";
import { getUmamiArticleViewsUrl, UMAMI } from "../../src/config/umami";

describe("Umami public article views configuration", () => {
  it("keeps bilingual paths ordered and encoded as repeated parameters", () => {
    const url = new URL(
      getUmamiArticleViewsUrl([
        "/posts/中文文章/",
        "/en/posts/english-article/",
      ]),
      "https://blog.example.com"
    );

    expect(url.origin).toBe("https://blog.example.com");
    expect(UMAMI.articleViewsProxyPath).toBe("/api/article-views/");
    expect(url.pathname).toBe(UMAMI.articleViewsProxyPath);
    expect(url.searchParams.getAll("path")).toEqual([
      "/posts/中文文章/",
      "/en/posts/english-article/",
    ]);
  });

  it("rejects an empty article path list", () => {
    expect(() => getUmamiArticleViewsUrl([])).toThrow(
      "At least one Umami article path is required"
    );
  });

  it("uses neutral first-party proxy paths without umami keywords", () => {
    expect(UMAMI.trackerProxyPath).toBe("/p/v.js");
    expect(UMAMI.trackerBuiltCollectEndpoint).toBe("/e.json");
    expect(UMAMI.collectProxyPath).toBe("/p/e.json");
    expect(UMAMI.trackerProxyPath.toLowerCase()).not.toContain("umami");
    expect(UMAMI.collectProxyPath.toLowerCase()).not.toContain("umami");
  });

  it("aligns tracker script dirname + COLLECT_API_ENDPOINT with collectProxyPath", () => {
    const trackerUrl = new URL(
      UMAMI.trackerProxyPath,
      "https://blog.gaazeon.com"
    );
    const derivedCollectUrl =
      trackerUrl.href.split("/").slice(0, -1).join("/") +
      UMAMI.trackerBuiltCollectEndpoint;
    const expectedCollectUrl = new URL(
      UMAMI.collectProxyPath,
      "https://blog.gaazeon.com"
    ).href;

    expect(derivedCollectUrl).toBe(expectedCollectUrl);
  });
});
