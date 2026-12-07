import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildUnifiedPaths,
  readArticles,
} from "../../scripts/auto-discover-bilingual";
import { scaffoldEnglishDrafts } from "../../scripts/create-english-drafts";
import { unifiedCommentPaths } from "../../src/utils/generated/bilingualMapping";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(os.tmpdir(), "astropaper-bilingual-"));
  tempDirs.push(dir);
  return dir;
}

function writePost(root: string, relPath: string, content: string): void {
  const fullPath = join(root, relPath);
  mkdirSync(join(fullPath, ".."), { recursive: true });
  writeFileSync(fullPath, content, "utf-8");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("bilingual nested directory support", () => {
  it("pairs articles in symmetric and asymmetric nested subdirectories and strips _ folders from URLs", () => {
    const blogRoot = createTempDir();
    const enRoot = join(blogRoot, "en");

    writePost(
      blogRoot,
      "2026/nested-note.md",
      `---\ntitle: "嵌套目录文章"\npubDatetime: 2026-01-01T00:00:00Z\ndescription: "desc"\n---\nBody`
    );
    writePost(
      enRoot,
      "2026/nested-note.md",
      `---\ntitle: "Nested Note"\noriginalTitle: "嵌套目录文章"\npubDatetime: 2026-01-01T00:00:00Z\ndescription: "desc"\n---\nBody`
    );

    writePost(
      blogRoot,
      "_2026/organized-post.md",
      `---\ntitle: "下划线目录文章"\nslug: "custom-organized"\npubDatetime: 2026-01-02T00:00:00Z\ndescription: "desc"\n---\nBody`
    );
    writePost(
      enRoot,
      "series/deep/organized-en.mdx",
      `---\ntitle: "Organized Post"\noriginalTitle: "下划线目录文章"\npubDatetime: 2026-01-02T00:00:00Z\ndescription: "desc"\n---\nBody`
    );

    writePost(
      blogRoot,
      "2026/draft-post.md",
      `---\ntitle: "草稿"\ndraft: true\npubDatetime: 2026-01-03T00:00:00Z\ndescription: "desc"\n---\nDraft`
    );
    writePost(
      blogRoot,
      "2026/_TEMPLATE.md",
      `---\ntitle: "Template"\npubDatetime: 2026-01-03T00:00:00Z\ndescription: "desc"\n---\nTemplate`
    );

    const zhArticles = readArticles(blogRoot, "zh-CN");
    const enArticles = readArticles(enRoot, "en");
    const unified = buildUnifiedPaths(zhArticles, enArticles);

    expect(zhArticles.map(a => a.relPath)).toEqual([
      "_2026/organized-post.md",
      "2026/nested-note.md",
    ]);
    expect(enArticles.map(a => a.relPath)).toEqual([
      "2026/nested-note.md",
      "series/deep/organized-en.mdx",
    ]);
    expect(unified).toEqual({
      嵌套目录文章: {
        zhPath: "/posts/2026/nested-note/",
        enPath: "/en/posts/2026/nested-note/",
      },
      下划线目录文章: {
        zhPath: "/posts/custom-organized/",
        enPath: "/en/posts/series/deep/organized-en/",
      },
    });
  });

  it("scaffolds English drafts for nested Chinese posts and avoids duplicating flat existing drafts", () => {
    const blogRoot = createTempDir();
    const enRoot = join(blogRoot, "en");

    writePost(
      blogRoot,
      "series/part-one.md",
      `---\ntitle: "系列第一篇"\npubDatetime: 2026-02-01T00:00:00Z\ndescription: "简介"\ntags:\n  - 开发\n---\n\n正文`
    );
    writePost(
      blogRoot,
      "series/part-two.md",
      `---\ntitle: "系列第二篇"\npubDatetime: 2026-02-02T00:00:00Z\ndescription: "简介2"\n---\n\n正文2`
    );
    writePost(
      enRoot,
      "part-two.md",
      `---\ntitle: "Already Flat"\noriginalTitle: "系列第二篇"\ndraft: false\n---\nExisting`
    );

    const created = scaffoldEnglishDrafts(blogRoot, enRoot, false);
    expect(created).toBe(1);

    const nestedDraftPath = join(enRoot, "series/part-one.md");
    expect(existsSync(nestedDraftPath)).toBe(true);
    expect(existsSync(join(enRoot, "series/part-two.md"))).toBe(false);

    const draftText = readFileSync(nestedDraftPath, "utf-8");
    expect(draftText).toContain("originalTitle: 系列第一篇");
    expect(draftText).toContain("locale: en");
    expect(draftText).toContain("draft: true");
  });

  it("checks originalTitle rather than skipping solely on flat filename collisions across nested posts", () => {
    const blogRoot = createTempDir();
    const enRoot = join(blogRoot, "en");

    writePost(
      blogRoot,
      "2025/guide.md",
      `---\ntitle: "2025 指南"\npubDatetime: 2025-01-01T00:00:00Z\ndescription: "desc"\n---\nBody 2025`
    );
    writePost(
      blogRoot,
      "2026/guide.md",
      `---\ntitle: "2026 指南"\npubDatetime: 2026-01-01T00:00:00Z\ndescription: "desc"\n---\nBody 2026`
    );
    // Flat historical translation matches ONLY 2025/guide.md via originalTitle
    writePost(
      enRoot,
      "guide.md",
      `---\ntitle: "2025 Guide"\noriginalTitle: "2025 指南"\ndraft: false\n---\nTranslated`
    );

    // Unrelated flat English-only post with colliding basename
    writePost(
      blogRoot,
      "2026/notes.md",
      `---\ntitle: "嵌套笔记"\npubDatetime: 2026-01-02T00:00:00Z\ndescription: "desc"\n---\nBody notes`
    );
    writePost(
      enRoot,
      "notes.md",
      `---\ntitle: "English Only Notes"\ndraft: false\n---\nOriginal English post`
    );

    // Two nested Chinese posts sharing the same basename
    writePost(
      blogRoot,
      "2025/index-note.md",
      `---\ntitle: "2025 同名文章"\npubDatetime: 2025-02-01T00:00:00Z\ndescription: "desc"\n---\nBody A`
    );
    writePost(
      blogRoot,
      "2026/index-note.md",
      `---\ntitle: "2026 同名文章"\npubDatetime: 2026-02-01T00:00:00Z\ndescription: "desc"\n---\nBody B`
    );

    // Historical renamed translation matching nested post by originalTitle
    writePost(
      blogRoot,
      "archive/old-post.md",
      `---\ntitle: "历史文章"\npubDatetime: 2024-01-01T00:00:00Z\ndescription: "desc"\n---\nOld body`
    );
    writePost(
      enRoot,
      "legacy-renamed.md",
      `---\ntitle: "Legacy Renamed"\noriginalTitle: "历史文章"\ndraft: false\n---\nOld translation`
    );

    const created = scaffoldEnglishDrafts(blogRoot, enRoot, false);
    expect(created).toBe(4);

    expect(existsSync(join(enRoot, "2025/guide.md"))).toBe(false);
    expect(existsSync(join(enRoot, "2026/guide.md"))).toBe(true);
    expect(existsSync(join(enRoot, "2026/notes.md"))).toBe(true);
    expect(existsSync(join(enRoot, "2025/index-note.md"))).toBe(true);
    expect(existsSync(join(enRoot, "2026/index-note.md"))).toBe(true);
    expect(existsSync(join(enRoot, "archive/old-post.md"))).toBe(false);

    expect(readFileSync(join(enRoot, "2026/guide.md"), "utf-8")).toContain(
      "originalTitle: 2026 指南"
    );
    expect(readFileSync(join(enRoot, "2026/notes.md"), "utf-8")).toContain(
      "originalTitle: 嵌套笔记"
    );
  });
});

describe("generated bilingualMapping locale invariants", () => {
  it("keeps zh/en routes properly prefixed, trailing-slashed, distinct, and free of zh aliases", () => {
    const entries = Object.entries(unifiedCommentPaths);
    expect(entries.length).toBeGreaterThan(0);

    for (const [title, entry] of entries) {
      expect(
        entry.zhPath.startsWith("/posts/"),
        `zhPath for ${title}: ${entry.zhPath}`
      ).toBe(true);
      expect(
        entry.enPath.startsWith("/en/posts/"),
        `enPath for ${title}: ${entry.enPath}`
      ).toBe(true);
      expect(entry.zhPath.endsWith("/")).toBe(true);
      expect(entry.enPath.endsWith("/")).toBe(true);
      expect(entry.zhPath).not.toBe(entry.enPath);

      for (const value of Object.values(entry)) {
        expect(value).not.toBe("zh");
        expect(value).not.toContain("/zh/");
        expect(value).not.toContain("/zh-CN/");
      }
    }
  });
});
