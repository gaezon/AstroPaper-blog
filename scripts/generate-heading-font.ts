#!/usr/bin/env tsx
/**
 * 预构建脚本：生成中文标题衬线字体子集（Noto Serif SC 600）
 *
 * 扫描文章、页面与界面文案中的标题非 ASCII 字符，按需从 Google Fonts 获取
 * 单文件 WOFF2 字体子集并缓存到 src/assets/fonts/，同时记录字符清单到
 * src/utils/generated/headingFontChars.json，确保构建与 CI 完全离线。
 */

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parse as parseYaml } from "yaml";
import { SITE } from "../src/config";
import en from "../src/i18n/locales/en";
import zhCN from "../src/i18n/locales/zh-CN";
import { POST_GLOB_EXT } from "../src/utils/post-extensions";

const SCRIPT_DIR = import.meta.dirname;
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const MANIFEST_FILE = path.join(
  REPO_ROOT,
  "src/utils/generated/headingFontChars.json"
);
const FONT_FILE = path.join(
  REPO_ROOT,
  "src/assets/fonts/noto-serif-sc-headings-600.woff2"
);

const FONT_FAMILY = "Noto Serif SC";
const FONT_WEIGHT = 600;
const FETCH_TIMEOUT_MS = 15_000;
const CHROME_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MARKDOWN_DIRS = [
  path.join(REPO_ROOT, "src/data/blog"),
  path.join(REPO_ROOT, "src/pages"),
];

export function collectUiHeadingStrings(): string {
  return [
    SITE.title,
    zhCN.site.title,
    zhCN.post.listTitle,
    zhCN.about.title,
    zhCN.milestones.title,
    zhCN.archives.title,
    zhCN.search.title,
    zhCN.tags.title,
    zhCN.index.title,
    zhCN.index.featuredPosts,
    zhCN.index.recentPosts,
    zhCN.language.translationNotFound,
    zhCN.language.missing.title,
    zhCN.language.missing.chinese,
    zhCN.language.missing.english,
    zhCN.error.notFound.title,
    en.site.title,
    en.post.listTitle,
    en.about.title,
    en.milestones.title,
    en.archives.title,
    en.search.title,
    en.tags.title,
  ].join("\n");
}

interface HeadingFontManifest {
  family: string;
  weight: number;
  chars: string;
}

export function isHeadingSubsetCodePoint(cp: number): boolean {
  return (
    cp === 0x00b7 ||
    (cp >= 0x2010 && cp <= 0x203b) ||
    (cp >= 0x2e80 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xffef) ||
    (cp >= 0x20000 && cp <= 0x323af)
  );
}

export function filterHeadingGlyphChars(text: string): string {
  const unique = new Set<string>();

  for (const ch of text) {
    if (/\s/u.test(ch)) continue;
    const cp = ch.codePointAt(0);
    if (cp !== undefined && isHeadingSubsetCodePoint(cp)) {
      unique.add(ch);
    }
  }

  return Array.from(unique)
    .sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!)
    .join("");
}

export function collectHeadingTextFromMarkdown(content: string): string {
  const parts: string[] = [];
  let body = content;

  const frontmatterMatch = content.match(
    /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/
  );
  if (frontmatterMatch) {
    body = content.slice(frontmatterMatch[0].length);
    try {
      const parsed = parseYaml(frontmatterMatch[1]) as Record<
        string,
        unknown
      > | null;
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.title === "string") {
          parts.push(parsed.title);
        }
        if (Array.isArray(parsed.tags)) {
          for (const tag of parsed.tags) {
            if (typeof tag === "string") {
              parts.push(tag);
            }
          }
        }
      }
    } catch {
      // Ignore malformed frontmatter and continue scanning headings.
    }
  }

  const withoutCodeFences = body.replace(
    /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\n]*$/gm,
    ""
  );

  for (const match of withoutCodeFences.matchAll(/^\s*#{1,2}\s+(.+)$/gm)) {
    if (match[1]) {
      parts.push(match[1]);
    }
  }

  return parts.join("\n");
}

async function scanMarkdownFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  for await (const relativePath of fs.glob(`**/*.${POST_GLOB_EXT}`, {
    cwd: dir,
  })) {
    files.push(path.join(dir, relativePath));
  }
  files.sort();
  return files;
}

async function isValidWoff2File(filePath: string): Promise<boolean> {
  try {
    const buffer = await fs.readFile(filePath);
    return (
      buffer.length > 500 && buffer.subarray(0, 4).toString("ascii") === "wOF2"
    );
  } catch {
    return false;
  }
}

async function readManifest(
  filePath: string
): Promise<HeadingFontManifest | null> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<HeadingFontManifest>;
    if (
      typeof parsed.family === "string" &&
      typeof parsed.weight === "number" &&
      typeof parsed.chars === "string"
    ) {
      return {
        family: parsed.family,
        weight: parsed.weight,
        chars: parsed.chars,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchHeadingWoff2(chars: string): Promise<Buffer> {
  const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@${FONT_WEIGHT}&text=${encodeURIComponent(chars)}`;
  const cssResponse = await fetch(cssUrl, {
    headers: { "User-Agent": CHROME_USER_AGENT },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!cssResponse.ok) {
    throw new Error(
      `Google Fonts CSS request failed: HTTP ${cssResponse.status}`
    );
  }

  const css = await cssResponse.text();
  const fontUrlMatch = css.match(
    /src:\s*url\(([^)]+)\)\s*format\(['"]woff2['"]\)/
  );
  if (!fontUrlMatch?.[1]) {
    throw new Error("Google Fonts CSS response did not contain a WOFF2 URL");
  }

  const fontUrl = fontUrlMatch[1].replace(/^['"]|['"]$/g, "");
  const fontResponse = await fetch(fontUrl, {
    headers: { "User-Agent": CHROME_USER_AGENT },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!fontResponse.ok) {
    throw new Error(
      `Google Fonts WOFF2 download failed: HTTP ${fontResponse.status}`
    );
  }

  const buffer = Buffer.from(await fontResponse.arrayBuffer());
  if (
    buffer.length <= 500 ||
    buffer.subarray(0, 4).toString("ascii") !== "wOF2"
  ) {
    throw new Error(
      `Downloaded font failed WOFF2 validation (size=${buffer.length})`
    );
  }

  return buffer;
}

async function main() {
  const textChunks: string[] = [];

  for (const dir of MARKDOWN_DIRS) {
    const mdFiles = await scanMarkdownFiles(dir);
    for (const file of mdFiles) {
      const content = await fs.readFile(file, "utf-8");
      textChunks.push(collectHeadingTextFromMarkdown(content));
    }
  }

  textChunks.push(collectUiHeadingStrings());

  const currentChars = filterHeadingGlyphChars(textChunks.join("\n"));
  const currentCharList = Array.from(currentChars);

  const cachedManifest = await readManifest(MANIFEST_FILE);
  const fontValid = await isValidWoff2File(FONT_FILE);
  const cachedSet = new Set(Array.from(cachedManifest?.chars ?? ""));
  const missingChars = currentCharList.filter(ch => !cachedSet.has(ch));

  const isCI = Boolean(process.env.CI || process.env.GITHUB_ACTIONS);

  if (isCI) {
    if (fontValid && missingChars.length === 0) {
      console.log(
        `⏭️  标题字体子集已覆盖全部 ${currentCharList.length} 个字符，CI 跳过生成`
      );
      return;
    }

    console.error("\n❌ CI 环境禁止联网生成标题字体子集！");
    if (!fontValid) {
      console.error(`  - 字体文件缺失或无效: ${FONT_FILE}`);
    }
    if (missingChars.length > 0) {
      console.error(
        `  - 缺失 ${missingChars.length} 个标题字符: ${missingChars.join("")}`
      );
    }
    console.error("\n请在本地运行以下命令并提交更新后的字体与清单文件：");
    console.error("  pnpm generate:heading-font\n");
    process.exit(1);
  }

  if (
    fontValid &&
    cachedManifest?.family === FONT_FAMILY &&
    cachedManifest?.weight === FONT_WEIGHT &&
    cachedManifest.chars === currentChars
  ) {
    console.log(
      `⏭️  标题字体子集未变更（${currentCharList.length} 个字符），跳过下载`
    );
    return;
  }

  console.log(
    `🔤 正在生成标题字体子集（${FONT_FAMILY} ${FONT_WEIGHT}，共 ${currentCharList.length} 个字符）...`
  );
  const woff2 = await fetchHeadingWoff2(currentChars);

  await fs.mkdir(path.dirname(FONT_FILE), { recursive: true });
  await fs.mkdir(path.dirname(MANIFEST_FILE), { recursive: true });

  await fs.writeFile(FONT_FILE, woff2);
  const manifest: HeadingFontManifest = {
    family: FONT_FAMILY,
    weight: FONT_WEIGHT,
    chars: currentChars,
  };
  await fs.writeFile(MANIFEST_FILE, `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(
    `✅ 标题字体子集已更新: ${(woff2.length / 1024).toFixed(1)} KB (${currentCharList.length} 个字符)`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch(error => {
    console.error("❌ 标题字体子集生成失败:", error);
    process.exit(1);
  });
}
