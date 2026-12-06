#!/usr/bin/env node

/**
 * Auto-discover bilingual (zh-CN/en) blog post pairs.
 *
 * Recursively scans post files under src/data/blog/ and src/data/blog/en/,
 * pairs non-draft entries by `originalTitle` / `title`, and emits
 * `src/utils/generated/bilingualMapping.ts`.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as prettier from "prettier";
import { getPath } from "../src/utils/getPath";
import {
  BLOG_PATH as BLOG_CONTENT_PATH,
  isPostFile,
  stripPostExtension,
} from "../src/utils/post-extensions";
import { slugifyStr } from "../src/utils/slugify";
import { parseMarkdownFrontmatter } from "./lib/frontmatter";

export interface DiscoveredArticle {
  relPath: string;
  routePath: string;
  title: string;
  originalTitle?: string;
}

type UnifiedPathInfo = {
  zhPath: string;
  enPath: string;
};

const isCI = Boolean(process.env.CI || process.env.NODE_ENV === "production");
const log = (message: string): void => {
  if (!isCI) {
    console.log(message);
  }
};

const PROJECT_ROOT = join(import.meta.dirname, "..");
const BLOG_PATH = join(PROJECT_ROOT, "src", "data", "blog");
const BLOG_EN_PATH = join(BLOG_PATH, "en");
const OUTPUT_FILE = join(
  PROJECT_ROOT,
  "src",
  "utils",
  "generated",
  "bilingualMapping.ts"
);

function collectPostRelativePaths(
  dir: string,
  locale: "zh-CN" | "en",
  relPrefix = ""
): string[] {
  if (!existsSync(dir)) return [];

  const relPaths: string[] = [];
  for (const dirent of readdirSync(dir, { withFileTypes: true })) {
    if (dirent.isDirectory()) {
      if (
        dirent.name.startsWith(".") ||
        (locale === "zh-CN" && relPrefix === "" && dirent.name === "en")
      ) {
        continue;
      }
      const nextPrefix = relPrefix
        ? `${relPrefix}/${dirent.name}`
        : dirent.name;
      relPaths.push(
        ...collectPostRelativePaths(join(dir, dirent.name), locale, nextPrefix)
      );
    } else if (
      dirent.isFile() &&
      !dirent.name.startsWith("_") &&
      isPostFile(dirent.name)
    ) {
      relPaths.push(relPrefix ? `${relPrefix}/${dirent.name}` : dirent.name);
    }
  }

  return relPaths.sort((a, b) => a.localeCompare(b));
}

export function readArticles(
  dir: string,
  locale: "zh-CN" | "en"
): DiscoveredArticle[] {
  const relPaths = collectPostRelativePaths(dir, locale);
  const articles: DiscoveredArticle[] = [];

  for (const relPath of relPaths) {
    const content = readFileSync(join(dir, relPath), "utf-8");
    const { data } = parseMarkdownFrontmatter(content);
    if (data.draft === true) continue;

    const customSlug =
      typeof data.slug === "string" && data.slug.trim()
        ? data.slug.trim()
        : undefined;
    const withoutExt = stripPostExtension(relPath);
    const defaultId = withoutExt
      .split("/")
      .map(seg => slugifyStr(seg))
      .join("/")
      .replace(/\/index$/, "");
    const id = customSlug || defaultId;
    const virtualFilePath =
      locale === "en"
        ? `${BLOG_CONTENT_PATH}/en/${relPath}`
        : `${BLOG_CONTENT_PATH}/${relPath}`;
    const routePath = getPath(id, virtualFilePath, true, customSlug);
    const title = typeof data.title === "string" ? data.title : "";
    const originalTitle =
      typeof data.originalTitle === "string" ? data.originalTitle : undefined;

    articles.push({ relPath, routePath, title, originalTitle });
  }

  return articles;
}

export function buildUnifiedPaths(
  zhArticles: DiscoveredArticle[],
  enArticles: DiscoveredArticle[]
): Record<string, UnifiedPathInfo> {
  const matchedEnPaths = new Set<string>();
  const unifiedPaths: Record<string, UnifiedPathInfo> = {};

  for (const zh of zhArticles) {
    const matchingEn = enArticles.find(en => {
      if (matchedEnPaths.has(en.relPath)) return false;
      if (en.originalTitle && zh.title && en.originalTitle === zh.title) {
        return true;
      }
      if (
        zh.originalTitle &&
        en.originalTitle &&
        zh.originalTitle === en.originalTitle
      ) {
        return true;
      }
      if (zh.originalTitle && en.title && zh.originalTitle === en.title) {
        return true;
      }
      return false;
    });

    if (!matchingEn) continue;

    matchedEnPaths.add(matchingEn.relPath);
    const key = zh.title || zh.originalTitle || zh.relPath;
    unifiedPaths[key] = {
      zhPath: zh.routePath,
      enPath: matchingEn.routePath,
    };
  }

  return unifiedPaths;
}

async function saveResults(
  unifiedPaths: Record<string, UnifiedPathInfo>
): Promise<void> {
  const rawContent = `/**
 * 自动生成的双语文章映射表
 *
 * 此文件由脚本自动生成，请勿手动编辑！
 * 如需重新生成，请运行: pnpm run generate:bilingual-mapping
 */

export const unifiedCommentPaths: Record<
  string,
  {
    zhPath: string;
    enPath: string;
  }
> = ${JSON.stringify(unifiedPaths, null, 2)};
`;
  const prettierConfig = await prettier.resolveConfig(OUTPUT_FILE);
  const mappingContent = await prettier.format(rawContent, {
    ...prettierConfig,
    filepath: OUTPUT_FILE,
  });

  if (
    existsSync(OUTPUT_FILE) &&
    readFileSync(OUTPUT_FILE, "utf-8") === mappingContent
  ) {
    log("✨ 映射关系未发生变化，跳过文件写入");
    return;
  }

  mkdirSync(dirname(OUTPUT_FILE), { recursive: true });
  writeFileSync(OUTPUT_FILE, mappingContent);
  log("📁 已更新文件: src/utils/generated/bilingualMapping.ts");
}

async function main(): Promise<void> {
  log("🔍 开始自动发现双语文章配对...");
  const zhArticles = readArticles(BLOG_PATH, "zh-CN");
  const enArticles = readArticles(BLOG_EN_PATH, "en");
  log(
    `📚 发现 ${zhArticles.length} 篇中文文章，${enArticles.length} 篇英文文章`
  );

  const unifiedPaths = buildUnifiedPaths(zhArticles, enArticles);
  const matchCount = Object.keys(unifiedPaths).length;
  log(`✅ 通过 originalTitle 匹配 ${matchCount} 对文章`);

  await saveResults(unifiedPaths);
}

const entryScriptPath = process.argv[1];

if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(resolve(entryScriptPath)).href
) {
  await main();
}
