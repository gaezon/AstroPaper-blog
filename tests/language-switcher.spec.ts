import { test, expect } from "@playwright/test";

test.describe("One-click language switcher", () => {
  for (const [path, label, locale, target] of [
    ["/posts/", "English", "en", "/en/posts/"],
    ["/en/posts/", "中文", "zh-CN", "/posts/"],
  ]) {
    test(`desktop order and keyboard switch from ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 480 });
      await page.goto(path);
      const nav = page.locator("#nav-menu");
      const links = nav.locator("#menu-items a");
      expect(
        await links.evaluateAll(items =>
          items.map(el => el.getAttribute("href")?.replace(/^\/en\//, "/"))
        )
      ).toEqual(["/posts/", "/tags/", "/archives/", "/about/", "/milestones/"]);
      const link = nav.getByRole("link", { name: label, exact: true });
      await expect(link).toHaveAttribute("hreflang", locale);
      await expect(link).toHaveAttribute("lang", locale);
      await expect(link).toBeInViewport({ ratio: 1 });
      await nav.locator('a[href$="/search/"]').focus();
      await page.keyboard.press("Tab");
      await expect(nav.locator("#theme-btn")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      await page.keyboard.press("Enter");
      await page.waitForURL(url => url.pathname === target);
      expect(
        await page.evaluate(() => localStorage.getItem("preferred-locale"))
      ).toBe(locale);
    });
  }

  test("remembers a switch immediately after the new header appears", async ({
    page,
  }) => {
    await page.goto("/en/");
    await page.evaluate(() => {
      localStorage.setItem("preferred-locale", "en");
      document.addEventListener(
        "astro:after-swap",
        () => {
          const link = document.querySelector<HTMLAnchorElement>(
            "header a[data-locale]"
          )!;
          // Keep this document open to inspect the preference before page-load.
          link.addEventListener("click", event => event.preventDefault(), {
            once: true,
          });
          link.click();
          document.body.dataset.earlyLocale =
            localStorage.getItem("preferred-locale") ?? "";
        },
        { once: true }
      );
    });
    await page.locator('#menu-items a[href="/en/posts/"]').click();
    await expect(page.locator("body")).toHaveAttribute(
      "data-early-locale",
      "zh-CN"
    );
  });

  test("keeps the target current across view transitions and hash changes", async ({
    page,
  }) => {
    await page.goto("/en/");
    await page.locator('#menu-items a[href="/en/posts/"]').click();
    const link = page.locator("header a[data-locale]");
    await expect(link).toHaveAttribute("href", "/posts/");
    await page.evaluate(() => history.replaceState(null, "", "?q=test#notes"));
    await link.click();
    await expect(page).toHaveURL(/\/posts\/\?q=test#notes$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  });

  for (const [path, target] of [
    ["/posts/2/", "/en/posts/2/"],
    ["/posts/3/", "/en/posts/"],
    [
      "/posts/hoarder-app-replace-cubox/",
      "/en/posts/self-host-hoarder-replace-cubox/",
    ],
    [
      "/en/translation-not-found/?target=en&path=%2Fposts%2Fupgrade-astropaper-git%2F",
      "/posts/upgrade-astropaper-git/",
    ],
  ]) {
    test(`switches directly from ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.locator("header a[data-locale]").click();
      await page.waitForURL(url => url.pathname === target && !url.search);
      await expect(page.locator("main h1")).toBeVisible();
    });
  }
});

test.describe("Translation Missing Page Localization", () => {
  test("Chinese missing-translation page uses localized primary copy", async ({
    page,
  }) => {
    await page.goto(
      "/translation-not-found/?target=en&path=%2Fposts%2Fhoarder-app-replace-cubox%2F"
    );

    await expect(
      page.getByRole("heading", { name: "暂无英文译文" })
    ).toBeVisible();
    await expect(
      page.getByText(
        "文章「自建 Karakeep（原 Hoarder）剪藏服务取代 Cubox：解决隐私与成本问题」暂无英文译文。"
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "返回上一页" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "阅读中文原文" })
    ).toHaveAttribute("href", "/posts/hoarder-app-replace-cubox/");
    await expect(
      page.getByRole("link", { name: "浏览全部中文文章" })
    ).toHaveAttribute("href", "/posts/");

    await expect(page.getByText("Go Back")).toHaveCount(0);
    await expect(page.getByText("Read in Chinese")).toHaveCount(0);
    await expect(page.getByText("Translation Not Available")).toHaveCount(0);
  });
});

test.describe("Language Switcher Mobile Navigation", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  for (const [path, label, target] of [
    ["/posts/", "English", "/en/posts/"],
    ["/en/posts/", "中文", "/posts/"],
  ]) {
    test(`switches directly by touch from ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.locator("#menu-btn").tap();
      await page
        .locator("#nav-menu")
        .getByRole("link", { name: label, exact: true })
        .tap();
      await page.waitForURL(url => url.pathname === target);
    });
  }

  test("search is available without opening the menu", async ({ page }) => {
    await page.goto("/posts/");
    await page.getByRole("link", { name: "搜索", exact: true }).tap();
    await page.waitForURL("**/search/");
  });
});
