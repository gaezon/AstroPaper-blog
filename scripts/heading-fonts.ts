import {
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { create } from "fontkitten";
import { parse, type DefaultTreeAdapterTypes } from "parse5";
import subsetFont from "subset-font";
import { parseMarkdownFrontmatter } from "./lib/frontmatter";
import { BLOG_PATH, POST_GLOB_EXT } from "../src/utils/post-extensions";
import { extractMarkdownHeadings } from "../src/utils/llms-content";
import { headingRanges } from "../src/utils/heading-fonts";
import zh from "../src/i18n/locales/zh-CN";
import en from "../src/i18n/locales/en";

type Warn = (message: string) => void;

function describe(char: string) {
  const hex = char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
  return `${char} (U+${hex})`;
}

export async function generateHeadingFonts(root: URL, warn: Warn) {
  const cwd = fileURLToPath(root);
  const output = join(cwd, "tmp/heading-fonts");
  const headings = [zh, en].flatMap(messages => [
    ...Object.values(messages.nav),
    messages.index.featuredPosts,
    messages.index.recentPosts,
    messages.post.listTitle,
    messages.post.relatedPosts,
    messages.comment.title,
    messages.error.notFound.title,
    messages.language.missing.title.replace(
      "{{language}}",
      messages.language.missing.english
    ),
    messages.language.missing.title.replace(
      "{{language}}",
      messages.language.missing.chinese
    ),
    messages.tags.title,
    messages.archives.title,
    messages.search.title,
  ]);
  // Markdown smart punctuation is applied after frontmatter and source collection.
  const sections: string[] = ["‘’“”–—…"];
  function collectSections(body: string) {
    for (const heading of extractMarkdownHeadings(body, 2)) {
      sections.push(heading.replace(/\p{Extended_Pictographic}|\uFE0F/gu, ""));
    }
  }
  // Static information pages share the same title face as post lists.
  for (const file of globSync("src/pages/**/*.md", { cwd })) {
    const { data, body } = parseMarkdownFrontmatter(
      readFileSync(join(cwd, file), "utf8")
    );
    collectSections(body);
    if (typeof data.title === "string") headings.push(data.title);
  }

  for (const file of globSync(`${BLOG_PATH}/**/[^_]*.${POST_GLOB_EXT}`, {
    cwd,
  })) {
    const { data, body } = parseMarkdownFrontmatter(
      readFileSync(join(cwd, file), "utf8")
    );
    if (data.draft || typeof data.title !== "string") continue;
    collectSections(body);
    headings.push(data.title);
    if (typeof data.homeTitle === "string") headings.push(data.homeTitle);
    if (Array.isArray(data.tags)) headings.push(...data.tags);
  }

  const fontFile =
    "@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-600-normal.woff2";
  const source = readFileSync(new URL(import.meta.resolve(fontFile)));
  mkdirSync(output, { recursive: true });
  // Keep Latin-only pages independent of the larger CJK subset.
  const chars = [...new Set(headings.join("") + " :0123456789")].sort();
  const extra = [...new Set(sections.join(""))]
    .filter(char => !chars.includes(char))
    .sort();
  const subsets = {
    latin: [...chars, ...extra].filter(char => headingRanges.latin.test(char)),
    cjk: chars.filter(char => headingRanges.cjk.test(char)),
    sections: extra.filter(char => headingRanges.cjk.test(char)),
  };
  for (const [name, glyphs] of Object.entries(subsets)) {
    const text = glyphs.join("");
    const font = await subsetFont(source, text, {
      targetFormat: "woff2",
      preserveNameIds: [0, 13, 14],
    });
    const face = create(font);
    if (face.isCollection) throw new Error("Expected a single heading font");
    const missing = [...text].filter(
      char => !face.hasGlyphForCodePoint(char.codePointAt(0)!)
    );
    if (missing.length) {
      warn(
        `${name}.woff2 缺少以下字形，将使用系统字体回退：${missing.map(describe).join(" ")}`
      );
    }
    const file = join(output, `${name}.woff2`);
    // Avoid invalidating a running dev server's font URLs on unchanged builds.
    if (!existsSync(file) || !readFileSync(file).equals(font))
      writeFileSync(file, font);
  }
  return new Set([...chars, ...extra]);
}

// Check the rendered text as well as the generator inputs, so a new UI label
// that bypasses the collection above is reported with a page to inspect.
export function checkRenderedHeadings(
  dir: URL,
  collected: ReadonlySet<string>,
  warn: Warn
) {
  const cwd = fileURLToPath(dir);
  const missing = new Map<string, string>();
  function visit(
    node: DefaultTreeAdapterTypes.Node,
    page: string,
    heading = false,
    prose = false
  ) {
    if ("attrs" in node) {
      if (["script", "style", "svg"].includes(node.tagName)) return;
      const classes =
        node.attrs.find(attr => attr.name === "class")?.value ?? "";
      if (/(?:^|\s)sr-only(?:\s|$)/.test(classes)) return;
      prose ||= classes.split(/\s+/).includes("app-prose");
      heading ||=
        (prose && node.tagName === "h2") ||
        /(?:^|[\s:])font-heading(?:\s|$)/.test(classes);
    }
    if (heading && "value" in node) {
      for (const char of node.value) {
        if (
          !/\p{Extended_Pictographic}|\uFE0F/u.test(char) &&
          !collected.has(char) &&
          !/\s/u.test(char) &&
          !missing.has(char)
        )
          missing.set(char, page);
      }
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes) visit(child, page, heading, prose);
    }
  }
  for (const file of globSync("**/*.html", { cwd })) {
    const html = readFileSync(join(cwd, file), "utf8");
    if (html.includes("font-heading")) visit(parse(html), file);
  }
  for (const [char, page] of missing) {
    warn(
      `${page} 使用了未收集的标题字符 ${describe(char)}，请检查 scripts/heading-fonts.ts`
    );
  }
}

export function headingFonts(): AstroIntegration {
  let collected: ReadonlySet<string>;
  return {
    name: "heading-fonts",
    hooks: {
      async "astro:config:setup"({ config, logger }) {
        collected = await generateHeadingFonts(config.root, message =>
          logger.warn(message)
        );
      },
      "astro:build:generated"({ dir, logger }) {
        checkRenderedHeadings(dir, collected, message => logger.warn(message));
      },
    },
  };
}
