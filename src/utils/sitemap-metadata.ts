import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import YAML from "yaml";
import { getPath } from "./getPath";
import { BLOG_PATH, isPostFile, stripPostExtension } from "./post-extensions";
import { slugifyStr } from "./slugify";

export type SitemapLocale = "zh-CN" | "en";

export interface MaxPostPageByLocale {
  "zh-CN": number;
  en: number;
}

export interface SitemapMetadata {
  lastmodByPath: Map<string, string>;
  maxPostPageByLocale: MaxPostPageByLocale;
}

interface ParsedPostMeta {
  routePath: string;
  pubTime: number;
  lastmodTime: number;
  lastmodIso: string;
  tags: string[];
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const PAGED_POST_LIST_RE = /^(\/en)?\/posts\/(\d+)$/;

function normalizeSitemapKey(pathname: string): string {
  return pathname.replace(/\/$/, "");
}

function collectPostRelativePaths(
  dir: string,
  locale: SitemapLocale,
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

function parsePostMeta(
  blogDir: string,
  relPath: string,
  locale: SitemapLocale
): ParsedPostMeta | null {
  const fullPath =
    locale === "en" ? join(blogDir, "en", relPath) : join(blogDir, relPath);
  const content = readFileSync(fullPath, "utf-8");
  const match = content.match(FRONTMATTER_RE);
  if (!match) return null;

  const parsed = YAML.parse(match[1]);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const data = parsed as Record<string, unknown>;
  if (data.draft === true) return null;

  const pubDate = data.pubDatetime ? new Date(String(data.pubDatetime)) : null;
  if (!pubDate || Number.isNaN(pubDate.getTime())) return null;

  const modDate = data.modDatetime ? new Date(String(data.modDatetime)) : null;
  const effectiveDate =
    modDate && !Number.isNaN(modDate.getTime()) && modDate > pubDate
      ? modDate
      : pubDate;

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
    locale === "en" ? `${BLOG_PATH}/en/${relPath}` : `${BLOG_PATH}/${relPath}`;
  const routePath = normalizeSitemapKey(
    getPath(id, virtualFilePath, true, customSlug)
  );

  const tags = Array.isArray(data.tags)
    ? data.tags.filter((tag): tag is string => typeof tag === "string")
    : ["others"];

  return {
    routePath,
    pubTime: pubDate.getTime(),
    lastmodTime: effectiveDate.getTime(),
    lastmodIso: effectiveDate.toISOString(),
    tags,
  };
}

function updateMaxLastmod(
  map: Map<string, number>,
  key: string,
  timestamp: number
): void {
  const prev = map.get(key) ?? 0;
  if (timestamp > prev) {
    map.set(key, timestamp);
  }
}

export function buildSitemapMetadata({
  blogDir,
  postPerPage,
}: {
  blogDir: string;
  postPerPage: number;
}): SitemapMetadata {
  const maxTimeByPath = new Map<string, number>();
  const maxPostPageByLocale: MaxPostPageByLocale = {
    "zh-CN": 1,
    en: 1,
  };

  for (const locale of ["zh-CN", "en"] as const) {
    const dir = locale === "en" ? join(blogDir, "en") : blogDir;
    const posts = collectPostRelativePaths(dir, locale)
      .map(relPath => parsePostMeta(blogDir, relPath, locale))
      .filter((item): item is ParsedPostMeta => item !== null)
      .sort((a, b) => b.pubTime - a.pubTime);

    const totalPages = Math.max(1, Math.ceil(posts.length / postPerPage));
    maxPostPageByLocale[locale] = totalPages;

    const prefix = locale === "en" ? "/en" : "";
    const homeKey = locale === "en" ? "/en" : "";

    for (let index = 0; index < posts.length; index++) {
      const post = posts[index];
      updateMaxLastmod(maxTimeByPath, post.routePath, post.lastmodTime);
      updateMaxLastmod(maxTimeByPath, homeKey, post.lastmodTime);
      updateMaxLastmod(maxTimeByPath, `${prefix}/archives`, post.lastmodTime);
      updateMaxLastmod(maxTimeByPath, `${prefix}/tags`, post.lastmodTime);

      const pageNum = Math.floor(index / postPerPage) + 1;
      const listKey =
        pageNum === 1 ? `${prefix}/posts` : `${prefix}/posts/${pageNum}`;
      updateMaxLastmod(maxTimeByPath, listKey, post.lastmodTime);

      for (const tag of post.tags) {
        updateMaxLastmod(
          maxTimeByPath,
          `${prefix}/tags/${slugifyStr(tag)}`,
          post.lastmodTime
        );
      }
    }
  }

  const lastmodByPath = new Map<string, string>();
  for (const [key, time] of maxTimeByPath.entries()) {
    lastmodByPath.set(key, new Date(time).toISOString());
  }

  return { lastmodByPath, maxPostPageByLocale };
}

export function resolvePaginationAlternateLocales(
  normalizedPath: string,
  maxPostPageByLocale: MaxPostPageByLocale
): SitemapLocale[] | null {
  const match = PAGED_POST_LIST_RE.exec(normalizedPath);
  if (!match) return null;

  const pageNum = Number(match[2]);
  const bothHavePage =
    pageNum <= maxPostPageByLocale["zh-CN"] &&
    pageNum <= maxPostPageByLocale.en;

  return bothHavePage ? ["zh-CN", "en"] : [];
}
