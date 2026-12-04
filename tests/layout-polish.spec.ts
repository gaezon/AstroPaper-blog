import { expect, test } from "@playwright/test";

const POST_CASES = [
  { locale: "zh-CN", path: "/posts/hoarder-app-replace-cubox/" },
  { locale: "en", path: "/en/posts/self-host-hoarder-replace-cubox/" },
];

const ABOUT_LAYOUT_PATHS = [
  "/about/",
  "/en/about/",
  "/contact/",
  "/en/contact/",
  "/privacy/",
  "/en/privacy/",
  "/milestones/",
  "/en/milestones/",
];

test.describe("layout polish", () => {
  for (const { locale, path } of POST_CASES) {
    test(`aligns back button, title, and article column on ${locale} desktop`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);

      const boxes = await page.evaluate(() => {
        const back = document
          .getElementById("back-button")
          ?.getBoundingClientRect();
        const title = document
          .getElementById("article-title")
          ?.getBoundingClientRect();
        const article = document
          .getElementById("article")
          ?.getBoundingClientRect();
        const sideToc = document
          .querySelector<HTMLElement>(".toc-side")
          ?.getBoundingClientRect();
        return { back, title, article, sideToc };
      });

      expect(boxes.back).toBeDefined();
      expect(boxes.title).toBeDefined();
      expect(boxes.article).toBeDefined();
      expect(
        Math.abs(boxes.back!.left - boxes.article!.left)
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(boxes.title!.left - boxes.article!.left)
      ).toBeLessThanOrEqual(2);
      expect(boxes.sideToc).toBeDefined();
      expect(boxes.sideToc!.width).toBeGreaterThan(0);
      expect(boxes.sideToc!.left).toBeGreaterThanOrEqual(
        boxes.article!.right - 1
      );
    });

    test(`aligns back button, title, and article column on ${locale} mobile without overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);

      const metrics = await page.evaluate(() => {
        const back = document
          .getElementById("back-button")
          ?.getBoundingClientRect();
        const title = document
          .getElementById("article-title")
          ?.getBoundingClientRect();
        const article = document
          .getElementById("article")
          ?.getBoundingClientRect();
        return {
          back,
          title,
          article,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });

      expect(
        Math.abs(metrics.back!.left - metrics.article!.left)
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(metrics.title!.left - metrics.article!.left)
      ).toBeLessThanOrEqual(2);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    });
  }

  for (const path of ABOUT_LAYOUT_PATHS) {
    test(`${path} renders a single h1 heading`, async ({ page }) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveCount(1);
    });
  }

  test("footer stays on one horizontal row on desktop and fits mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");

    const desktopFooter = await page.evaluate(() => {
      const footer = document.querySelector("footer");
      const groups = footer?.querySelectorAll(":scope > div:last-child > div");
      const left = groups?.[0]?.getBoundingClientRect();
      const right = groups?.[1]?.getBoundingClientRect();
      const links = Array.from(footer?.querySelectorAll("a") ?? []).map(a =>
        a.getBoundingClientRect()
      );
      return {
        groupCount: groups?.length ?? 0,
        left,
        right,
        maxLinkHeight: Math.max(...links.map(r => r.height)),
      };
    });

    expect(desktopFooter.groupCount).toBe(2);
    expect(
      Math.abs(desktopFooter.left!.top - desktopFooter.right!.top)
    ).toBeLessThanOrEqual(4);
    expect(desktopFooter.right!.left).toBeGreaterThan(
      desktopFooter.left!.right
    );
    expect(desktopFooter.maxLinkHeight).toBeLessThan(32);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(
      mobileOverflow.clientWidth
    );
  });

  test("header brand and desktop navigation stay separated without overflow in both locales", async ({
    page,
  }) => {
    for (const path of ["/", "/en/"]) {
      for (const viewport of [
        { width: 768, height: 900 },
        { width: 1280, height: 900 },
      ]) {
        await page.setViewportSize(viewport);
        await page.goto(path);

        const metrics = await page.evaluate(() => {
          const brandLink = document
            .querySelector<HTMLElement>("#top-nav-wrap a[href]")
            ?.getBoundingClientRect();
          const firstNavItem = document
            .querySelector<HTMLElement>("#menu-items a")
            ?.getBoundingClientRect();
          return {
            brandLink,
            firstNavItem,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          };
        });

        expect(metrics.brandLink).toBeDefined();
        expect(metrics.firstNavItem).toBeDefined();
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
        expect(
          metrics.firstNavItem!.left - metrics.brandLink!.right
        ).toBeGreaterThanOrEqual(12);
      }
    }
  });
});
