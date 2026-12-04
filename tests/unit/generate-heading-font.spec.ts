import { describe, expect, it } from "vitest";
import {
  collectHeadingTextFromMarkdown,
  filterHeadingGlyphChars,
} from "../../scripts/generate-heading-font";

describe("generate-heading-font helpers", () => {
  it("extracts frontmatter title, tags, and h1/h2 headings while ignoring code fences and h3", () => {
    const markdown = `---
title: 自建服务指南
tags:
  - 自托管
  - 隐私
---

# 一级标题

普通正文内容不应该被收集。

## 二级标题

### 三级标题不应收集

\`\`\`md
# 代码块里的伪标题
## 也不应收集
\`\`\`

~~~markdown
## 波浪号代码块伪标题
~~~
`;

    const extracted = collectHeadingTextFromMarkdown(markdown);
    expect(extracted).toContain("自建服务指南");
    expect(extracted).toContain("自托管");
    expect(extracted).toContain("隐私");
    expect(extracted).toContain("一级标题");
    expect(extracted).toContain("二级标题");
    expect(extracted).not.toContain("普通正文");
    expect(extracted).not.toContain("三级标题");
    expect(extracted).not.toContain("伪标题");
  });

  it("filters to unique sorted non-ASCII CJK and heading punctuation characters", () => {
    const chars = filterHeadingGlyphChars(
      "Gaazeon 2026：自建「博客」，自建！\n\t "
    );
    expect(chars).toBe("「」博客建自！，：");
  });
});
