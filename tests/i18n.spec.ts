import { test, expect } from "@playwright/test";

test.describe("i18n regressions", () => {
  for (const [home, prefix] of [
    ["/", "/posts/"],
    ["/en/", "/en/posts/"],
  ]) {
    test(`homepage guides stay in the current language at ${home}`, async ({
      page,
    }) => {
      await page.addInitScript(() =>
        localStorage.setItem("preferred-locale", "zh-CN")
      );
      await page.goto(home);
      const links = page.locator("#featured a");
      await expect(links).toHaveCount(3);
      await expect(links.first()).toHaveAttribute(
        "href",
        prefix +
          (home === "/"
            ? "Why-did-I-start-blogging/"
            : "why-i-started-blogging/")
      );
      await expect(page.locator("#recent-posts h3")).toHaveCount(4);
      for (const link of await links.all()) {
        const href = await link.getAttribute("href");
        expect(href?.startsWith(prefix)).toBe(true);
        await expect(
          page.locator(`#recent-posts a[href="${href}"]`)
        ).toHaveCount(0);
        const response = await page.request.get(href!, { maxRedirects: 0 });
        expect(response.status(), href!).toBe(200);
      }
    });
  }

  test("english blog nav item should stay highlighted", async ({ page }) => {
    await page.goto("/en/posts/");
    const blogLink = page.locator('#nav-menu a[href="/en/posts/"]').first();
    const hasActiveClass = await blogLink.evaluate(el =>
      el.classList.contains("active-nav")
    );
    expect(hasActiveClass).toBeTruthy();
  });

  test("english post back button should link to english home", async ({
    page,
  }) => {
    await page.goto("/en/");
    await page.waitForFunction(
      () => window.sessionStorage.getItem("backUrl") !== null
    );
    const firstPostLink = page.locator("main ul li a").first();
    await firstPostLink.click();
    await expect(page.locator("#back-button")).toHaveAttribute(
      "href",
      /^\/en\//
    );
  });

  test("language switcher should preserve search query when switching locales", async ({
    page,
  }) => {
    await page.goto("/en/search/?q=astro");
    const zhLink = page.locator('header a[hreflang="zh-CN"]').first();
    const href = await zhLink.getAttribute("href");
    expect(href).toContain("?q=astro");
  });

  test("english tags page should exist", async ({ page }) => {
    const response = await page.goto("/en/tags/");
    expect(response?.status()).toBe(200);
  });

  test("english archives page should exist", async ({ page }) => {
    const response = await page.goto("/en/archives/");
    expect(response?.status()).toBe(200);
  });

  test("translated tag should switch to localized english tag detail page", async ({
    page,
  }) => {
    await page.goto("/tags/自托管/");

    const enLink = page.locator('header a[hreflang="en"]').first();
    await expect(enLink).toHaveAttribute("href", "/en/tags/self-hosting/");

    const alternateHref = await page.evaluate(
      () =>
        document
          .querySelector('link[rel="alternate"][hreflang="en"]')
          ?.getAttribute("href") ?? null
    );

    expect(alternateHref).toContain("/en/tags/self-hosting/");
  });

  test("shared tag should keep the localized tag detail page", async ({
    page,
  }) => {
    await page.goto("/tags/ai/");

    const enLink = page.locator('header a[hreflang="en"]').first();
    await expect(enLink).toHaveAttribute("href", "/en/tags/ai/");

    const alternateHref = await page.evaluate(
      () =>
        document
          .querySelector('link[rel="alternate"][hreflang="en"]')
          ?.getAttribute("href") ?? null
    );

    expect(alternateHref).toContain("/en/tags/ai/");
  });

  test("zh-only tag should still fall back to english tag index", async ({
    page,
  }) => {
    await page.goto("/tags/开发/");

    const enLink = page.locator('header a[hreflang="en"]').first();
    await expect(enLink).toHaveAttribute("href", "/en/tags/");

    const alternateHref = await page.evaluate(
      () =>
        document
          .querySelector('link[rel="alternate"][hreflang="en"]')
          ?.getAttribute("href") ?? null
    );

    expect(alternateHref).toBeNull();
  });

  test("translated tag should switch from en to zh tag detail page", async ({
    page,
  }) => {
    await page.goto("/en/tags/self-hosting/");

    const zhLink = page.locator('header a[hreflang="zh-CN"]').first();
    const href = await zhLink.getAttribute("href");
    expect(href).toMatch(
      /\/tags\/%E8%87%AA%E6%89%98%E7%AE%A1\/|\/tags\/自托管\//
    );

    const alternateHref = await page.evaluate(
      () =>
        document
          .querySelector('link[rel="alternate"][hreflang="zh-CN"]')
          ?.getAttribute("href") ?? null
    );

    expect(alternateHref).toMatch(
      /\/tags\/%E8%87%AA%E6%89%98%E7%AE%A1\/|\/tags\/自托管\//
    );
  });

  test("translated tag should switch from en productivity to zh 效率工具", async ({
    page,
  }) => {
    await page.goto("/en/tags/productivity/");

    const zhLink = page.locator('header a[hreflang="zh-CN"]').first();
    const href = await zhLink.getAttribute("href");
    expect(href).toMatch(
      /\/tags\/%E6%95%88%E7%8E%87%E5%B7%A5%E5%85%B7\/|\/tags\/效率工具\//
    );

    const alternateHref = await page.evaluate(
      () =>
        document
          .querySelector('link[rel="alternate"][hreflang="zh-CN"]')
          ?.getAttribute("href") ?? null
    );

    expect(alternateHref).toMatch(
      /\/tags\/%E6%95%88%E7%8E%87%E5%B7%A5%E5%85%B7\/|\/tags\/效率工具\//
    );
  });

  test("retired tag pages redirect to the tag they were merged into", async ({
    page,
  }) => {
    for (const [from, to] of [
      ["/tags/hoarder/", "/tags/%E8%87%AA%E6%89%98%E7%AE%A1/"],
      ["/tags/青龙面板/", "/tags/%E8%87%AA%E6%89%98%E7%AE%A1/"],
      ["/en/tags/automation/", "/en/tags/productivity/"],
    ]) {
      const response = await page.goto(from);
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(to);
    }
  });

  test("ships the locale redirect script only on the Chinese homepage", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "zh-CN");
    });

    await page.goto("/");
    expect(await page.content()).toContain("detectLocaleFromNavigator");

    await page.goto("/posts/");
    expect(await page.content()).not.toContain("detectLocaleFromNavigator");

    await page.goto("/en/");
    expect(await page.content()).not.toContain("detectLocaleFromNavigator");
  });

  test("redirects `/` to `/en/` when the stored locale is English", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "en");
    });

    await page.goto("/");
    await expect(page).toHaveURL(/\/en\/$/);
  });

  test("keeps `/` after ClientRouter navigation from a Chinese inner page", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.removeItem("preferred-locale");
    });

    await page.goto("/posts/hoarder-app-replace-cubox/");
    await expect(page).toHaveURL(/\/posts\/hoarder-app-replace-cubox\/$/);

    await Promise.all([
      page.waitForURL(url => url.pathname === "/"),
      page.locator("#back-button").click(),
    ]);

    expect(new URL(page.url()).pathname).toBe("/");
    expect(await page.content()).toContain("detectLocaleFromNavigator");
  });

  test("does not redirect `/` to `/en/` for search or AI crawlers", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      locale: "en-US",
    });
    const crawlerPage = await context.newPage();

    await crawlerPage.goto("/");
    expect(new URL(crawlerPage.url()).pathname).toBe("/");
    expect(await crawlerPage.locator("html").getAttribute("lang")).toBe(
      "zh-CN"
    );

    await context.close();
  });

  test("redirects legacy privacy and cookie policy URLs to canonical privacy pages", async ({
    page,
  }) => {
    for (const [from, to] of [
      ["/privacy-policy/", "/privacy/"],
      ["/en/privacy-policy/", "/en/privacy/"],
      ["/cookie-policy/", "/privacy/"],
      ["/en/cookie-policy/", "/en/privacy/"],
      [
        "/en/posts/tailscale-site-to-site-异地组网/",
        "/en/posts/tailscale-site-to-site-openwrt-p2p/",
      ],
      ["/en/posts/upgrade-astropaper-git/", "/posts/upgrade-astropaper-git/"],
    ]) {
      const response = await page.goto(from);
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(to);
    }
  });

  test("pagination pages deduplicate titles and avoid broken hreflang alternates", async ({
    page,
  }) => {
    await page.goto("/posts/");
    const page1Title = await page.title();

    await page.goto("/posts/2/");
    const page2Title = await page.title();
    expect(page2Title).not.toBe(page1Title);

    await page.goto("/posts/3/");
    await expect(
      page.locator('link[rel="alternate"][hreflang="en"]')
    ).toHaveCount(0);
  });
});

for (const prefix of ["/", "/en/"]) {
  test(`home teasers keep the full post title available on ${prefix}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 710 });
    await page.addInitScript(() =>
      localStorage.setItem("preferred-locale", "zh-CN")
    );
    await page.goto(prefix);
    const card = page
      .locator("#recent-posts li")
      .filter({ has: page.locator('a[href*="cline-notion-mcp-gcp"]') });
    const label =
      prefix === "/"
        ? "用一句话记下一笔订阅"
        : "Logging a subscription in one sentence";
    await expect(card.locator("h3")).toHaveText(label);
    await expect(card.locator("p")).toHaveCSS("-webkit-line-clamp", "none");
    await card.locator("a").click();
    await expect(page.locator("#article-title")).toContainText(
      "Cline + Notion MCP"
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Notion/i
    );
  });
  test(`contact and milestones stay readable on a phone at ${prefix}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 710 });
    await page.goto(prefix + "contact/");
    await expect(page.locator('main a[href^="mailto:"]')).toBeInViewport({
      ratio: 1,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
    await page.goto(prefix + "milestones/");
    await expect(
      page.locator('main a[href^="' + prefix + 'posts/"]')
    ).toHaveAttribute(
      "href",
      prefix +
        "posts/" +
        (prefix === "/"
          ? "Why-did-I-start-blogging/"
          : "why-i-started-blogging/")
    );
  });
}
