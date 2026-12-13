import { test, expect, type Page } from "@playwright/test";

const POST_PATH = "/posts/OBS-safe-broadcast-pitfalls/";
const EN_POST_PATH =
  "/en/posts/obs-live-streaming-safe-broadcast-delay-pitfalls/";
const NO_TOC_POST_PATH = "/posts/Why-did-I-start-blogging/";

const waitForToc = async (page: Page) => {
  await page.locator("[data-toc-nav] a").first().waitFor({ state: "attached" });
};

/** Scrolls to the comments, retrying while lazy content changes page height. */
const scrollPastArticle = async (page: Page) => {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "instant",
          });
          const article = document.getElementById("article");
          return (article?.getBoundingClientRect().bottom ?? 0) <= 0;
        }),
      { timeout: 15000 }
    )
    .toBe(true);
};

const openPopover = async (page: Page) => {
  const fab = page.locator("#post-fab button");
  await expect(fab).toBeVisible();
  await fab.click();
  await expect(page.locator("#toc-popover")).toBeVisible();
};

test.describe("post table of contents", () => {
  test("shows the side TOC on wide screens and hides the floating button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    await expect(page.locator("#toc-inline")).toBeHidden();
    await expect(page.locator(".toc-side")).toBeVisible();
    await expect(page.locator("#post-fab")).toBeHidden();
    await expect(
      page.locator(".toc-side [data-toc-nav] a").first()
    ).toHaveAttribute("href", /^#/);
  });

  test("tucks away the mobile TOC during reading and restores it on upward scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(POST_PATH);
    await waitForToc(page);
    const fab = page.locator("#post-fab");
    await expect(fab).toBeHidden();
    await expect(page.locator("#toc-inline")).toBeVisible();
    await expect(fab.locator("button")).toHaveCSS("height", "44px");
    const scroll = (top: number) =>
      page.evaluate(top => window.scrollBy({ top, behavior: "instant" }), top);
    await scroll(800);
    await expect(fab).toHaveCSS("opacity", "0");
    await expect(fab).toHaveCSS("pointer-events", "none");
    const progress = page.locator("#reading-progress");
    expect((await progress.boundingBox())!.width).toBeGreaterThan(0);
    await scroll(-60);
    await expect(fab).toHaveCSS("opacity", "1");
    await expect(fab).toHaveCSS("opacity", "0");
    await scroll(-40);
    await openPopover(page);
    await scroll(180);
    await expect(fab).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");
    await expect(page.locator("#toc-popover")).toBeHidden();
    await scrollPastArticle(page);
    await expect
      .poll(async () => (await progress.boundingBox())!.width)
      .toBe(390);
  });

  test("uses the inline TOC below the side breakpoint", async ({ page }) => {
    await page.setViewportSize({ width: 1279, height: 900 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    await expect(page.locator(".toc-side")).toBeHidden();
    await expect(page.locator("#toc-inline")).toBeVisible();
    await expect(page.locator("#post-fab")).toBeHidden();
  });

  test("opens the popover, closes it after navigation, and restores aria state", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    const fab = page.locator("#post-fab button");
    await expect(fab).toHaveAttribute("aria-expanded", "false");
    const inline = page.locator("#toc-inline");
    await inline.click();
    await expect(inline).toHaveAttribute("aria-expanded", "true");
    await expect(fab).toHaveAttribute("aria-expanded", "true");
    await expect(fab).toHaveAttribute("aria-label", "关闭目录");

    const link = page.locator("#toc-popover [data-toc-nav] a").nth(2);
    const href = await link.getAttribute("href");
    await link.click();

    await expect(page.locator("#toc-popover")).toBeHidden();
    await expect(fab).toHaveAttribute("aria-expanded", "false");
    await expect(inline).toHaveAttribute("aria-expanded", "false");
    await expect(fab).toHaveAttribute("aria-label", "打开文章目录");
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    expect(decodeURIComponent(page.url())).toContain(decodeURIComponent(href!));
  });

  test("follows the reading position and falls back to the last heading", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    const secondHeading = page.locator("#article h2").nth(1);
    const secondId = await secondHeading.getAttribute("id");
    await secondHeading.evaluate(heading => {
      window.scrollTo({
        top: heading.getBoundingClientRect().top + window.scrollY - 80,
        behavior: "instant",
      });
    });

    const activeLink = page.locator(
      `.toc-side [data-toc-nav] a[href="#${secondId}"]`
    );
    await expect(activeLink).toHaveAttribute("aria-current", "true");

    // Re-scroll on each poll because lazy comments expand scrollHeight near the bottom.
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "instant",
          });
          return (
            Math.ceil(window.scrollY + window.innerHeight) >=
            document.documentElement.scrollHeight - 2
          );
        })
      )
      .toBe(true);
    const lastLink = page.locator(".toc-side [data-toc-nav] a").last();
    await expect(lastLink).toHaveAttribute("aria-current", "true");
  });

  test("jumps to the article with the skip link", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    const skipLink = page.locator(".toc-skip");
    await skipLink.focus();
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");

    await expect
      .poll(() => page.evaluate(() => document.activeElement?.id ?? ""))
      .toBe("article");
  });

  test("localizes labels in Chinese and English", async ({ page }) => {
    await page.goto(POST_PATH);
    await waitForToc(page);
    await expect(page.locator(".toc-label").first()).toHaveText("目录");
    await expect(page.locator("#post-fab button")).toHaveAttribute(
      "aria-label",
      "打开文章目录"
    );
    await expect(page.locator(".toc-skip")).toHaveText("跳过目录");

    await page.goto(EN_POST_PATH);
    await waitForToc(page);
    await expect(page.locator(".toc-label").first()).toHaveText(
      "Table of Contents"
    );
    await expect(page.locator("#post-fab button")).toHaveAttribute(
      "aria-label",
      "Open Table of Contents"
    );
    await expect(page.locator(".toc-skip")).toHaveText(
      "Skip table of contents"
    );
  });

  test("scrolls back to the top from the side TOC", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST_PATH);
    await waitForToc(page);

    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      })
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);

    await page.locator(".toc-side [data-back-to-top]").click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("brings back a floating action after the side TOC scrolls away", async ({
    page,
  }) => {
    // Use 640px height so the article bottom can scroll out of view when comments are empty.
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.goto(POST_PATH);
    await waitForToc(page);
    await expect(page.locator("#post-fab")).toBeHidden();

    await scrollPastArticle(page);
    await expect(page.locator("#post-fab")).toBeVisible();
    await expect(page.locator("#post-fab button")).toHaveAttribute(
      "data-has-toc",
      ""
    );

    await openPopover(page);
    await page.locator("#toc-popover [data-back-to-top]").click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("keeps a back-to-top fallback where the Popover API is unavailable", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      delete (HTMLElement.prototype as unknown as { showPopover?: () => void })
        .showPopover;
    });
    // Use 640px height so the article bottom can scroll out of view when comments are empty.
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.goto(POST_PATH);
    await waitForToc(page);
    await expect(page.locator("#post-fab")).toBeHidden();

    // Past the 30% back-to-top threshold, but still inside the article.
    await page.evaluate(() =>
      window.scrollTo({
        top: Math.round(document.documentElement.scrollHeight * 0.4),
        behavior: "instant",
      })
    );
    await expect(page.locator(".toc-side")).toBeVisible();
    await expect(page.locator("#post-fab")).toBeHidden();

    await scrollPastArticle(page);
    const fab = page.locator("#post-fab button");
    await expect(page.locator("#post-fab")).toBeVisible();
    await expect(fab).toHaveAttribute("data-no-popover", "");
    await expect(fab).toHaveAttribute("aria-label", "返回顶部");
    await fab.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("keeps the back-to-top button for posts without a TOC", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(NO_TOC_POST_PATH);

    await expect(page.locator(".toc-side")).toHaveCount(0);
    await expect(page.locator("#toc-popover")).toHaveCount(0);
    const fab = page.locator("#post-fab button");
    await expect(fab).toHaveAttribute("aria-label", "返回顶部");
    await expect(page.locator("#post-fab")).toBeHidden();

    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      })
    );
    await expect(page.locator("#post-fab")).toBeVisible();
    await fab.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("re-initializes after a client-side navigation", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "zh-CN");
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    await page
      .locator('a[href="/posts/OBS-safe-broadcast-pitfalls/"]')
      .first()
      .click();

    await waitForToc(page);
    await expect(page).toHaveURL(new RegExp(`${POST_PATH}$`));
    await expect(page.locator(".toc-side")).toBeVisible();
  });
});

test("floating controls leave the footer links reachable on narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(POST_PATH);
  await scrollPastArticle(page);
  const fab = page.locator("#post-fab button");
  await expect(fab).toBeVisible();
  const buttonBox = await fab.boundingBox();
  for (const link of await page.locator("footer a").all()) {
    const box = await link.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(buttonBox!.x);
  }
});

test("English inline contents and section anchors support keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(EN_POST_PATH);
  const inline = page.locator("#toc-inline");
  await expect(inline).toHaveAccessibleName("Open Table of Contents");
  await inline.press("Enter");
  await expect(page.locator("#toc-popover")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(inline).toBeFocused();
  const anchor = page.locator("#article h2 .heading-link").first();
  await expect(anchor).toHaveCSS("opacity", "0");
  await anchor.focus();
  await expect(anchor).toHaveCSS("opacity", "1");
  await anchor.press("Enter");
  expect(new URL(page.url()).hash).toBe(await anchor.getAttribute("href"));
});
