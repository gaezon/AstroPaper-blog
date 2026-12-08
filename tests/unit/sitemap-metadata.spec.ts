import { describe, expect, it } from "vitest";
import {
  buildSitemapMetadata,
  resolvePaginationAlternateLocales,
} from "../../src/utils/sitemap-metadata";
import { SITE } from "../../src/config";

describe("sitemap metadata helpers", () => {
  it("computes lastmod entries for posts, home, archives, and tags", () => {
    const metadata = buildSitemapMetadata({
      blogDir: "src/data/blog",
      postPerPage: SITE.postPerPage,
    });

    // Post with modDatetime uses modDatetime instead of pubDatetime
    expect(metadata.lastmodByPath.get("/posts/hoarder-app-replace-cubox")).toBe(
      new Date("2025-12-15T00:00:00.000+08:00").toISOString()
    );
    expect(metadata.lastmodByPath.get("/en/posts/ibkr-drip")).toBe(
      new Date("2026-07-16T00:00:00.000+08:00").toISOString()
    );

    // Home, archives, and post lists receive non-empty ISO lastmod dates
    for (const key of [
      "",
      "/en",
      "/posts",
      "/en/posts",
      "/archives",
      "/en/archives",
    ]) {
      const value = metadata.lastmodByPath.get(key);
      expect(value, `Expected lastmod for ${key || "/"}`).toBeDefined();
      expect(Number.isNaN(new Date(value!).getTime())).toBe(false);
    }

    // ZH has 9 posts and EN has 8 posts (excluding draft) -> 3 ZH pages, 2 EN pages with postPerPage=4
    expect(metadata.maxPostPageByLocale["zh-CN"]).toBeGreaterThanOrEqual(
      metadata.maxPostPageByLocale.en
    );
  });

  it("prevents pagination hreflang alternates when target locale lacks that page", () => {
    const limits = { "zh-CN": 3, en: 2 };

    expect(resolvePaginationAlternateLocales("/posts/2", limits)).toEqual([
      "zh-CN",
      "en",
    ]);
    expect(resolvePaginationAlternateLocales("/en/posts/2", limits)).toEqual([
      "zh-CN",
      "en",
    ]);
    expect(resolvePaginationAlternateLocales("/posts/3", limits)).toEqual([]);
    expect(resolvePaginationAlternateLocales("/posts", limits)).toBeNull();
    expect(
      resolvePaginationAlternateLocales(
        "/posts/hoarder-app-replace-cubox",
        limits
      )
    ).toBeNull();
  });
});
