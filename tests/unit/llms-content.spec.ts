import { describe, expect, it } from "vitest";
import {
  buildIndexMd,
  buildLlmsFullTxt,
  buildLlmsTxt,
  extractMarkdownHeadings,
} from "../../src/utils/llms-content";

describe("llms and markdown discovery helpers", () => {
  const sampleZh = [
    {
      locale: "zh-CN" as const,
      title: "自建 Karakeep 取代 Cubox",
      url: "https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/",
      description: "Docker 部署 Karakeep 替代方案。",
      pubDatetime: new Date("2024-06-08T00:00:00Z"),
      modDatetime: new Date("2025-12-15T00:00:00Z"),
      tags: ["自托管", "隐私"],
      headings: ["前言", "自建安装步骤"],
      counterpartUrl:
        "https://blog.gaazeon.com/en/posts/self-host-hoarder-replace-cubox/",
    },
  ];
  const sampleEn = [
    {
      locale: "en" as const,
      title: "Self-Host Karakeep to Replace Cubox",
      url: "https://blog.gaazeon.com/en/posts/self-host-hoarder-replace-cubox/",
      description: "Docker Compose guide for Karakeep.",
      pubDatetime: new Date("2024-06-08T00:00:00Z"),
      modDatetime: null,
      tags: ["Self-hosting"],
      headings: ["Prologue", "Docker Compose Setup"],
      counterpartUrl:
        "https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/",
    },
  ];

  it("extracts h2/h3 headings while ignoring fenced code comments", () => {
    const md = [
      "## First Heading",
      "```bash",
      "## Not a heading",
      "```",
      "### Second Heading ###",
    ].join("\n");

    expect(extractMarkdownHeadings(md)).toEqual([
      "First Heading",
      "Second Heading",
    ]);
  });

  it("includes article catalogs in llms.txt, llms-full.txt, and index.md", () => {
    const input = {
      siteUrl: "https://blog.gaazeon.com/",
      zhPosts: sampleZh,
      enPosts: sampleEn,
    };

    const llms = buildLlmsTxt(input);
    const llmsFull = buildLlmsFullTxt(input);
    const indexMd = buildIndexMd(input);

    for (const doc of [llms, llmsFull, indexMd]) {
      expect(doc).toContain(
        "https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/"
      );
      expect(doc).toContain(
        "https://blog.gaazeon.com/en/posts/self-host-hoarder-replace-cubox/"
      );
    }

    expect(llmsFull).toContain("Sections: 前言 | 自建安装步骤");
    expect(llmsFull).toContain("Updated: 2025-12-15");
    expect(llmsFull).toContain(
      "English translation: https://blog.gaazeon.com/en/posts/self-host-hoarder-replace-cubox/"
    );
  });
});
