import { describe, expect, it } from "vitest";
import {
  buildBreadcrumbs,
  toBreadcrumbListJsonLd,
  type BreadcrumbItem,
} from "../../src/utils/breadcrumbs";

const SITE_ORIGIN = "https://blog.gaazeon.com";

describe("buildBreadcrumbs", () => {
  it("returns empty array for home and non-reachable routes", () => {
    for (const [locale, pathname] of [
      ["zh-CN", "/"],
      ["en", "/en/"],
      ["zh-CN", "/about/"],
      ["en", "/en/about/"],
    ] as const) {
      expect(
        buildBreadcrumbs({
          locale,
          pathname,
          pageTitle: "x",
          siteOrigin: SITE_ORIGIN,
        })
      ).toEqual([]);
    }
  });

  it("builds 3-item crumbs for zh-CN and en post pages", () => {
    const zhCrumbs = buildBreadcrumbs({
      locale: "zh-CN",
      pathname: "/posts/foo-bar/",
      pageTitle: "Foo Bar",
      siteOrigin: SITE_ORIGIN,
    });
    expect(zhCrumbs).toEqual([
      { name: "首页", item: "https://blog.gaazeon.com/" },
      { name: "文章", item: "https://blog.gaazeon.com/posts/" },
      { name: "Foo Bar", item: "https://blog.gaazeon.com/posts/foo-bar/" },
    ]);

    const enCrumbs = buildBreadcrumbs({
      locale: "en",
      pathname: "/en/posts/foo-bar/",
      pageTitle: "Foo Bar",
      siteOrigin: SITE_ORIGIN,
    });
    expect(enCrumbs).toEqual([
      { name: "Home", item: "https://blog.gaazeon.com/en/" },
      { name: "Posts", item: "https://blog.gaazeon.com/en/posts/" },
      { name: "Foo Bar", item: "https://blog.gaazeon.com/en/posts/foo-bar/" },
    ]);
  });

  it("uses tagName when provided and falls back to pathname segment on tag detail pages", () => {
    const withTagName = buildBreadcrumbs({
      locale: "zh-CN",
      pathname: "/tags/self-hosted/",
      pageTitle: "ignored",
      tagName: "Self Hosted",
      siteOrigin: SITE_ORIGIN,
    });
    expect(withTagName).toHaveLength(3);
    expect(withTagName[2].name).toBe("Self Hosted");

    const fromPath = buildBreadcrumbs({
      locale: "en",
      pathname: "/en/tags/network/",
      pageTitle: "ignored",
      siteOrigin: SITE_ORIGIN,
    });
    expect(fromPath).toHaveLength(3);
    expect(fromPath[2].name).toBe("network");
  });

  it("builds 2-item crumbs for tag index pages", () => {
    expect(
      buildBreadcrumbs({
        locale: "zh-CN",
        pathname: "/tags/",
        pageTitle: "ignored",
        siteOrigin: SITE_ORIGIN,
      })
    ).toHaveLength(2);
    expect(
      buildBreadcrumbs({
        locale: "en",
        pathname: "/en/tags/",
        pageTitle: "ignored",
        siteOrigin: SITE_ORIGIN,
      })
    ).toHaveLength(2);
  });

  it.each([
    { locale: "zh-CN" as const, pathname: "/posts/demo/", origin: SITE_ORIGIN },
    {
      locale: "zh-CN" as const,
      pathname: "/tags/",
      origin: `${SITE_ORIGIN}/`,
    },
    {
      locale: "zh-CN" as const,
      pathname: "/tags/ai/",
      origin: `${SITE_ORIGIN}/`,
    },
    { locale: "en" as const, pathname: "/en/posts/demo/", origin: SITE_ORIGIN },
    {
      locale: "en" as const,
      pathname: "/en/tags/",
      origin: `${SITE_ORIGIN}/`,
    },
    {
      locale: "en" as const,
      pathname: "/en/tags/ai/",
      origin: `${SITE_ORIGIN}/`,
    },
  ])(
    "preserves non-empty names, valid absolute URLs, and locale prefix consistency for $pathname ($origin)",
    ({ locale, pathname, origin }) => {
      const crumbs = buildBreadcrumbs({
        locale,
        pathname,
        pageTitle: "Demo Title",
        tagName: pathname.includes("/tags/") ? "AI" : undefined,
        siteOrigin: origin,
      });

      expect(crumbs.length).toBeGreaterThanOrEqual(2);

      const normalizedOrigin = origin.replace(/\/+$/, "");
      const expectedHome =
        locale === "en" ? `${normalizedOrigin}/en/` : `${normalizedOrigin}/`;
      expect(crumbs[0].item).toBe(expectedHome);
      expect(crumbs[crumbs.length - 1].item).toBe(
        `${normalizedOrigin}${pathname}`
      );

      for (const crumb of crumbs) {
        expect(crumb.name.length).toBeGreaterThan(0);
        expect(() => new URL(crumb.item)).not.toThrow();
      }

      for (let i = 1; i < crumbs.length; i++) {
        const itemPath = new URL(crumbs[i].item).pathname;
        if (locale === "en") {
          expect(itemPath.startsWith("/en/")).toBe(true);
        } else {
          expect(itemPath.startsWith("/en/")).toBe(false);
          expect(itemPath.startsWith("/")).toBe(true);
        }
      }
    }
  );

  it("toBreadcrumbListJsonLd assigns contiguous 1..n positions", () => {
    const cases: BreadcrumbItem[][] = [
      [],
      [{ name: "Home", item: `${SITE_ORIGIN}/` }],
      [
        { name: "Home", item: `${SITE_ORIGIN}/` },
        { name: "Posts", item: `${SITE_ORIGIN}/posts/` },
        { name: "A", item: `${SITE_ORIGIN}/posts/a/` },
        { name: "Extra", item: `${SITE_ORIGIN}/posts/a/extra/` },
      ],
    ];

    for (const items of cases) {
      const result = toBreadcrumbListJsonLd(items);
      expect(result["@type"]).toBe("BreadcrumbList");
      expect(result.itemListElement).toHaveLength(items.length);
      result.itemListElement.forEach((el, index) => {
        expect(el["@type"]).toBe("ListItem");
        expect(el.position).toBe(index + 1);
        expect(el.name).toBe(items[index].name);
        expect(el.item).toBe(items[index].item);
      });
    }
  });

  it("produces contiguous 1..3 positions across the full post breadcrumb JSON-LD pipeline", () => {
    for (const [locale, pathname] of [
      ["zh-CN", "/posts/hello/"],
      ["en", "/en/posts/hello/"],
    ] as const) {
      const crumbs = buildBreadcrumbs({
        locale,
        pathname,
        pageTitle: "Hello",
        siteOrigin: SITE_ORIGIN,
      });
      const jsonld = toBreadcrumbListJsonLd(crumbs);
      expect(jsonld.itemListElement.map(el => el.position)).toEqual([1, 2, 3]);
    }
  });
});
