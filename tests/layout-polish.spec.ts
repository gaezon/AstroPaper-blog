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

  test("separates post list rows with hairlines and roomy padding", async ({
    page,
  }) => {
    for (const path of ["/", "/en/"]) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);

      const result = await page.evaluate(() => {
        const listItems = Array.from(
          document.querySelectorAll<HTMLElement>("#recent-posts li")
        );
        const fallback =
          listItems.length >= 2
            ? listItems
            : Array.from(document.querySelectorAll<HTMLElement>("main li"));
        const bodyColor = getComputedStyle(document.body).color;
        const rows = fallback.slice(0, 2).map(li => {
          const liStyle = getComputedStyle(li);
          const link = li.querySelector<HTMLElement>("a");
          const linkStyle = link ? getComputedStyle(link) : null;
          const desc = li.querySelector<HTMLElement>("p");
          const descStyle = desc ? getComputedStyle(desc) : null;
          return {
            borderTopWidth: liStyle.borderTopWidth,
            paddingTop: Number.parseFloat(liStyle.paddingTop),
            paddingBottom: Number.parseFloat(liStyle.paddingBottom),
            lineClamp: descStyle?.webkitLineClamp ?? "",
            linkColor: linkStyle?.color ?? "",
            linkDecoration: linkStyle?.textDecorationLine ?? "",
          };
        });
        return { bodyColor, rows };
      });

      expect(result.rows.length).toBeGreaterThanOrEqual(2);
      for (const row of result.rows) {
        expect(row.borderTopWidth).toBe("1px");
        expect(row.paddingTop).toBeGreaterThanOrEqual(20);
        expect(row.paddingBottom).toBeGreaterThanOrEqual(20);
        expect(row.lineClamp).toBe("2");
        expect(row.linkColor).toBe(result.bodyColor);
        expect(row.linkDecoration).toBe("none");
      }
    }
  });

  test("gives the article header Anthropic-like breathing room", async ({
    page,
  }) => {
    for (const { path } of POST_CASES) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);

      const spacing = await page.evaluate(() => {
        const title = document.getElementById("article-title");
        const metaRow = title?.parentElement
          ?.nextElementSibling as HTMLElement | null;
        const article = document.getElementById("article");
        const titleBox = title?.getBoundingClientRect();
        const metaBox = metaRow?.getBoundingClientRect();
        const articleBox = article?.getBoundingClientRect();
        return {
          titleToMeta: titleBox && metaBox ? metaBox.top - titleBox.bottom : -1,
          metaToArticle:
            metaBox && articleBox ? articleBox.top - metaBox.bottom : -1,
        };
      });

      expect(spacing.titleToMeta).toBeGreaterThanOrEqual(16);
      expect(spacing.titleToMeta).toBeLessThanOrEqual(48);
      expect(spacing.metaToArticle).toBeGreaterThanOrEqual(40);
    }
  });
});
