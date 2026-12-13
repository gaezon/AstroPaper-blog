import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { create } from "fontkitten";
import { expect, test } from "vitest";
import {
  checkRenderedHeadings,
  generateHeadingFonts,
} from "../../scripts/heading-fonts";
import { headingRanges } from "../../src/utils/heading-fonts";

test("English punctuation stays in the Latin subset and preload range", () => {
  expect(headingRanges.cjk.test("It’s here — “finally”…")).toBe(false);
  for (const char of ["\u2000", "—", "’", "…", "\u206f"]) {
    expect(headingRanges.latin.test(char)).toBe(true);
    expect(headingRanges.cjk.test(char)).toBe(false);
  }
  for (const char of ["\u1fff", "\u2070", "中", "🤖"]) {
    expect(headingRanges.latin.test(char)).toBe(false);
    expect(headingRanges.cjk.test(char)).toBe(true);
  }
});

test("reads and writes under the Astro root and warns about missing glyphs", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "heading-fonts-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const blog = join(root, "src/data/blog/en");
  mkdirSync(blog, { recursive: true });
  writeFileSync(
    join(blog, "sample.mdx"),
    "---\ntitle: It’s here — finally… 🤖\n---\n## 松鼠\n### 松茸\n~~~\n## 棕榈\n~~~\n"
  );
  const warnings: string[] = [];
  await generateHeadingFonts(pathToFileURL(root), message =>
    warnings.push(message)
  );
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("🤖 (U+1F916)");
  for (const name of ["latin", "cjk", "sections"]) {
    const font = create(
      readFileSync(join(root, "tmp/heading-fonts", name + ".woff2"))
    );
    if (font.isCollection) throw new Error("Expected a single font");
    expect(font.hasGlyphForCodePoint("鼠".codePointAt(0)!)).toBe(
      name === "sections"
    );
    for (const char of "茸棕")
      expect(font.hasGlyphForCodePoint(char.codePointAt(0)!)).toBe(false);
    for (const char of "—‘’“”…") {
      expect(font.hasGlyphForCodePoint(char.codePointAt(0)!)).toBe(
        name === "latin"
      );
    }
  }
});

test("reports uncollected rendered labels once and ignores body text", ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "heading-html-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    join(dir, "index.html"),
    '<p>正文</p><div class="max-sm:font-heading">主<span>页页</span><span class="sr-only">切换</span></div>'
  );
  const warnings: string[] = [];
  checkRenderedHeadings(pathToFileURL(dir), new Set("主"), message =>
    warnings.push(message)
  );
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("index.html");
  expect(warnings[0]).toContain("页 (U+9875)");
});
