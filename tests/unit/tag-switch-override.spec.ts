import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AstroGlobal } from "astro";

const mockGetCollection = vi.fn();

vi.mock("astro:content", () => ({
  getCollection: mockGetCollection,
}));

vi.mock("astro:i18n", () => ({
  getRelativeLocaleUrl: vi.fn(),
}));

const {
  alignTagSegments,
  getLcsAnchors,
  getTagSwitchOverride,
  resetTagSwitchCaches,
} = await import("../../src/utils/getTagSwitchOverride");

describe("getTagSwitchOverride LCS anchor alignment", () => {
  beforeEach(() => {
    mockGetCollection.mockReset();
    resetTagSwitchCaches();
  });

  it("uses shared anchor tags to keep post-anchor segments aligned", () => {
    const zh = ["自托管", "docker-extra", "ai", "效率工具"];
    const en = ["self-hosting", "ai", "productivity"];

    expect(getLcsAnchors(zh, en)).toEqual(["ai"]);
    expect(alignTagSegments(zh, en)).toEqual([
      ["自托管", "self-hosting"],
      ["效率工具", "productivity"],
    ]);
  });

  it("aligns multiple segments separated by multiple anchors", () => {
    const zh = ["开发", "shared-one", "博客", "投资", "shared-two", "随笔"];
    const en = [
      "development",
      "shared-one",
      "blogging",
      "shared-two",
      "essays",
    ];

    expect(getLcsAnchors(zh, en)).toEqual(["shared-one", "shared-two"]);
    expect(alignTagSegments(zh, en)).toEqual([
      ["开发", "development"],
      ["博客", "blogging"],
      ["随笔", "essays"],
    ]);
  });

  it("maps Chinese tag URLs via LCS anchor alignment while preserving pagination and search", async () => {
    mockGetCollection.mockImplementation(async (name: string) => {
      if (name === "blog") {
        return [
          {
            data: {
              title: "Post A",
              tags: ["自托管", "extra-zh-tag", "ai", "效率工具"],
              draft: false,
            },
          },
        ];
      }

      return [
        {
          data: {
            title: "Post A EN",
            originalTitle: "Post A",
            tags: ["self-hosting", "ai", "productivity"],
            draft: false,
          },
        },
      ];
    });

    const astroMock = {
      currentLocale: "zh-CN",
      url: new URL("https://blog.gaazeon.com/tags/效率工具/2/?from=nav#top"),
    } as unknown as AstroGlobal;

    const result = await getTagSwitchOverride(astroMock);
    expect(result).toEqual({
      switchOverride: {
        en: "/en/tags/productivity/2/?from=nav#top",
      },
      alternateURLs: {
        en: "/en/tags/productivity/2/",
      },
      disableAutoAlternates: true,
    });
  });

  it("falls back to target tag index when no counterpart tag mapping exists", async () => {
    mockGetCollection.mockImplementation(async () => []);

    const astroMock = {
      currentLocale: "en",
      url: new URL("https://blog.gaazeon.com/en/tags/unknown-tag/?q=1"),
    } as unknown as AstroGlobal;

    const result = await getTagSwitchOverride(astroMock);
    expect(result).toEqual({
      switchOverride: {
        "zh-CN": "/tags/?q=1",
      },
      alternateURLs: {},
      disableAutoAlternates: true,
    });
  });

  it("returns empty no-op config for unsupported locales", async () => {
    const astroMock = {
      currentLocale: "fr",
      url: new URL("https://blog.gaazeon.com/fr/tags/ai/"),
    } as unknown as AstroGlobal;

    const result = await getTagSwitchOverride(astroMock);
    expect(result).toEqual({
      switchOverride: {},
      alternateURLs: {},
      disableAutoAlternates: false,
    });
  });
});
