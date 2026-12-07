import { describe, expect, it } from "vitest";
import {
  createArticleViewPathResolver,
  getArticleViewPaths,
} from "../../src/utils/article-view-paths";

describe("article view paths", () => {
  const zhPath = "/posts/sample-zh-post/";
  const enPath = "/en/posts/sample-en-post/";
  const resolvePaths = createArticleViewPathResolver({
    示例文章: { zhPath, enPath },
  });

  it("returns the same Chinese-first pair for both locales", () => {
    expect(resolvePaths(zhPath)).toEqual([zhPath, enPath]);
    expect(resolvePaths(enPath)).toEqual([zhPath, enPath]);
  });

  it("returns a fresh array copy so caller mutations do not corrupt cached pairs", () => {
    const first = resolvePaths(zhPath);
    first.push("/extra/");
    expect(resolvePaths(enPath)).toEqual([zhPath, enPath]);
  });

  it("returns only the current path for an unpaired article", () => {
    const unpaired = "/posts/__nonexistent-unpaired-test__/";
    expect(resolvePaths(unpaired)).toEqual([unpaired]);
    expect(getArticleViewPaths(unpaired)).toEqual([unpaired]);
  });
});
