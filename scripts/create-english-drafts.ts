#!/usr/bin/env tsx

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import YAML from "yaml";
import { SITE } from "../src/config";
import { isPostFile } from "../src/utils/post-extensions";
import { parseMarkdownFrontmatter } from "./lib/frontmatter";

const BLOG_BASE = "src/data/blog";
const EN_BASE = join(BLOG_BASE, "en");
const FORCE = process.argv.includes("--force");

function normalizeDate(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim().length > 0) return value;
  return undefined;
}

function buildEnglishDraft(content: string): string {
  const { data, body } = parseMarkdownFrontmatter(content);

  const cnTitle = data.title ? String(data.title) : "";
  const cnDesc = data.description ? String(data.description) : "";

  const english: Record<string, unknown> = {
    author: data.author ?? SITE.author,
    pubDatetime: normalizeDate(data.pubDatetime) ?? new Date().toISOString(),
  };

  const mod = normalizeDate(data.modDatetime);
  if (mod) english.modDatetime = mod;

  english.title = `TODO: Translate — ${cnTitle}`;
  english.featured = Boolean(data.featured);
  english.draft = true;
  english.tags = Array.isArray(data.tags) ? data.tags.map(String) : [];

  if (data.ogImage) english.ogImage = data.ogImage;
  english.description = `TODO: Translate — ${cnDesc}`;
  if (typeof data.hideEditPost !== "undefined") {
    english.hideEditPost = data.hideEditPost;
  }
  if (typeof data.hideToc !== "undefined") {
    english.hideToc = data.hideToc;
  }
  if (data.timezone) english.timezone = data.timezone;
  if (typeof data.slug === "string" && data.slug.trim()) {
    english.slug = data.slug;
  }

  english.locale = "en";
  english.originalTitle = cnTitle;

  const frontmatter = YAML.stringify(english, { indent: 2 }).trimEnd();
  const bodyContent = body.startsWith("\n") ? body : `\n${body}`;

  return `---\n${frontmatter}\n---\n\n<!-- TODO: Translate body content below into English -->${bodyContent}`;
}

function collectChinesePostRelativePaths(
  dir: string,
  relPrefix = ""
): string[] {
  if (!existsSync(dir)) return [];

  const relPaths: string[] = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (
        ent.name.startsWith(".") ||
        ent.name.startsWith("_") ||
        (relPrefix === "" && ent.name === "en")
      ) {
        continue;
      }
      const nextPrefix = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      relPaths.push(
        ...collectChinesePostRelativePaths(join(dir, ent.name), nextPrefix)
      );
    } else if (
      ent.isFile() &&
      !ent.name.startsWith("_") &&
      isPostFile(ent.name)
    ) {
      relPaths.push(relPrefix ? `${relPrefix}/${ent.name}` : ent.name);
    }
  }

  return relPaths.sort((a, b) => a.localeCompare(b));
}

function collectExistingOriginalTitles(enBase: string): Set<string> {
  const originalTitles = new Set<string>();

  const walk = (dir: string) => {
    if (!existsSync(dir)) return;

    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!ent.name.startsWith(".")) {
          walk(join(dir, ent.name));
        }
        continue;
      }

      if (!ent.isFile() || ent.name.startsWith("_") || !isPostFile(ent.name)) {
        continue;
      }

      const content = readFileSync(join(dir, ent.name), "utf-8");
      const { data } = parseMarkdownFrontmatter(content);
      if (typeof data.originalTitle === "string" && data.originalTitle.trim()) {
        originalTitles.add(data.originalTitle.trim());
      }
    }
  };

  walk(enBase);
  return originalTitles;
}

export function scaffoldEnglishDrafts(
  blogBase = BLOG_BASE,
  enBase = EN_BASE,
  force = FORCE
): number {
  mkdirSync(enBase, { recursive: true });
  const relPaths = collectChinesePostRelativePaths(blogBase);
  const existingOriginalTitles = force
    ? new Set<string>()
    : collectExistingOriginalTitles(enBase);

  let created = 0;
  for (const relPath of relPaths) {
    const src = join(blogBase, relPath);
    const dst = join(enBase, relPath);
    if (!force && existsSync(dst)) continue;

    const srcContent = readFileSync(src, "utf-8");
    const { data } = parseMarkdownFrontmatter(srcContent);
    const cnTitle = typeof data.title === "string" ? data.title.trim() : "";

    if (!force && cnTitle && existingOriginalTitles.has(cnTitle)) {
      continue;
    }

    mkdirSync(dirname(dst), { recursive: true });
    const out = buildEnglishDraft(srcContent);
    writeFileSync(dst, out, "utf-8");
    created++;
    if (cnTitle) {
      existingOriginalTitles.add(cnTitle);
    }
    console.log(`Created EN draft: ${relative(process.cwd(), dst)}`);
  }

  return created;
}

function main() {
  const created = scaffoldEnglishDrafts();

  console.log(
    created > 0 ? `\n✅ ${created} draft(s) created.` : "No drafts needed."
  );
}

const entryScriptPath = process.argv[1];

if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(resolve(entryScriptPath)).href
) {
  main();
}
