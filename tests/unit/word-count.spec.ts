import { describe, expect, it } from "vitest";
import { countArticleWords } from "../../src/utils/word-count";

describe("countArticleWords", () => {
  it("returns 0 for empty or missing content", () => {
    expect(countArticleWords()).toBe(0);
    expect(countArticleWords("   \n\t ")).toBe(0);
  });

  it("counts mixed Chinese characters and English words while stripping Markdown/code fences", () => {
    const sample = [
      "## 标题 Title",
      "",
      "使用 [Docker Compose](https://example.com/docs) 自建 Karakeep 服务。",
      "",
      "```yaml",
      "services:",
      "  karakeep:",
      "    image: ghcr.io/karakeep-app/karakeep:release",
      "```",
    ].join("\n");

    // Chinese chars: 标,题,使,用,自,建,服,务 = 8
    // Latin words: Title, Docker, Compose, Karakeep = 4
    expect(countArticleWords(sample)).toBe(12);
  });
});
