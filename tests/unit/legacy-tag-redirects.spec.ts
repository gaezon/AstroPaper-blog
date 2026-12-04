import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { slugifyStr } from "@/utils/slugify";
import { LEGACY_TAG_MAPS, LEGACY_TAG_REDIRECTS } from "@/config/tag-redirects";

const BLOG_DIRS = {
  "zh-CN": path.resolve("src/data/blog"),
  en: path.resolve("src/data/blog/en"),
} as const;

function currentTagSlugs(dir: string): Set<string> {
  const slugs = new Set<string>();
  for (const file of fs.readdirSync(dir)) {
    if (!/\.mdx?$/.test(file)) continue;
    const source = fs.readFileSync(path.join(dir, file), "utf-8");
    const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
    const data = frontmatter ? parse(frontmatter) : {};
    if (data?.draft) continue;
    for (const tag of data?.tags ?? ["others"]) slugs.add(slugifyStr(tag));
  }
  return slugs;
}

describe("legacy tag redirects", () => {
  for (const [locale, map] of Object.entries(LEGACY_TAG_MAPS)) {
    const live = currentTagSlugs(BLOG_DIRS[locale as keyof typeof BLOG_DIRS]);

    it(`${locale}: every target is a live tag`, () => {
      const missing = Object.values(map).filter(to => !live.has(to));
      expect(missing).toEqual([]);
    });

    it(`${locale}: no retired slug shadows a live tag`, () => {
      const shadowing = Object.keys(map).filter(from => live.has(from));
      expect(shadowing).toEqual([]);
    });
  }

  it("emits locale-prefixed sources pointing at slashed tag pages", () => {
    expect(LEGACY_TAG_REDIRECTS["/tags/hoarder"]).toBe("/tags/自托管/");
    expect(LEGACY_TAG_REDIRECTS["/tags/青龙面板"]).toBe("/tags/自托管/");
    expect(LEGACY_TAG_REDIRECTS["/en/tags/automation"]).toBe(
      "/en/tags/productivity/"
    );
  });
});
