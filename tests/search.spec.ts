import { expect, test } from "@playwright/test";
import * as pagefind from "pagefind";

test("search groups section hits, paginates and clears the query on a phone", async ({
  page,
}) => {
  // Dev builds have no generated index. Exercise the real engine with a small corpus.
  const { index } = await pagefind.createIndex();
  if (!index) throw new Error("Failed to create Pagefind index");
  try {
    for (let i = 1; i <= 6; i++) {
      await index.addHTMLFile({
        url: `/posts/example-${i}/`,
        content: `<html lang="zh-CN"><body><main data-pagefind-body><h1 id="article-title">OBS 示例 ${i}</h1><h2 id="audio">音频</h2><p>测试 OBS 声音</p><h2 id="video">画面</h2><p>OBS 画面</p><h2 id="footnotes">Footnotes</h2><p>OBS</p><aside data-pagefind-ignore>点击加载评论</aside></main></body></html>`,
      });
    }
    const { files } = await index.getFiles();
    await page.route("**/pagefind/**", route => {
      const path = new URL(route.request().url()).pathname.slice(
        "/pagefind/".length
      );
      const file = files.find(f => f.path === path);
      if (!file) return route.abort();
      return route.fulfill({
        body: Buffer.from(file.content),
        contentType: path.endsWith(".js")
          ? "text/javascript"
          : "application/octet-stream",
      });
    });
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/search/?q=obs");
    const input = page.getByRole("searchbox");
    await expect(input).toHaveValue("obs");
    await expect(page.locator("main [role=status]")).toHaveText(
      "找到 6 篇文章"
    );
    const results = page.locator("#search-results li");
    await expect(results).toHaveCount(5);
    const first = results.first();
    await expect(first.locator("h2")).toHaveCount(1);
    await expect(first.locator("p mark").first()).toContainText("OBS");
    await expect(first.locator('a[href*="#"]')).toHaveCount(2);
    await expect(first).not.toContainText("Footnotes");
    await expect(first.locator("p")).not.toContainText("示例");
    await page.getByRole("button", { name: "显示更多文章" }).click();
    await expect(results).toHaveCount(6);
    await expect(results.last().locator("h2 a")).toBeFocused();
    await input.fill("点击加载评论");
    await expect(page.locator("main [role=status]")).toContainText("没有找到");
    await page.getByRole("button", { name: "清空搜索" }).click();
    await expect(input).toBeFocused();
    await expect(page).toHaveURL(/\/search\/$/);
    await expect(results).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("backUrl"))).toBe(
      "/search/"
    );
  } finally {
    await pagefind.close();
  }
});

test("English search handles an unavailable index without losing the query", async ({
  page,
}) => {
  await page.route("**/pagefind/pagefind.js", route => route.abort());
  await page.goto("/en/search/?q=notebook");
  await expect(page.getByRole("searchbox")).toHaveValue("notebook");
  await expect(page.locator("main [role=status]")).toContainText("unavailable");
});
