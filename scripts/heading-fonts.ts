import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import subsetFont from "subset-font";
import { parseMarkdownFrontmatter } from "./lib/frontmatter";
import { BLOG_PATH, POST_GLOB_EXT } from "../src/utils/post-extensions";
import { headingRanges } from "../src/utils/heading-fonts";
import zh from "../src/i18n/locales/zh-CN";
import en from "../src/i18n/locales/en";

export async function generateHeadingFonts() {
  const headings = [zh, en].flatMap(messages => [
    ...Object.values(messages.nav),
    messages.index.featuredPosts,
    messages.index.recentPosts,
    messages.post.listTitle,
    messages.tags.title,
    messages.archives.title,
    messages.search.title,
  ]);
  for (const file of globSync(`${BLOG_PATH}/**/[^_]*.${POST_GLOB_EXT}`)) {
    const { data } = parseMarkdownFrontmatter(readFileSync(file, "utf8"));
    if (data.draft || typeof data.title !== "string") continue;
    headings.push(data.title);
    if (Array.isArray(data.tags)) headings.push(...data.tags);
  }

  const fontFile =
    "@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-600-normal.woff2";
  const source = readFileSync(new URL(import.meta.resolve(fontFile)));
  mkdirSync("tmp/heading-fonts", { recursive: true });
  // Keep Latin-only pages independent of the larger CJK subset.
  const chars = [...new Set(headings.join("") + " :0123456789")].sort();
  for (const [name, range] of Object.entries(headingRanges)) {
    const text = chars.filter(char => range.test(char)).join("");
    const font = await subsetFont(source, text, {
      targetFormat: "woff2",
      preserveNameIds: [0, 13, 14],
    });
    writeFileSync(`tmp/heading-fonts/${name}.woff2`, font);
  }
}
