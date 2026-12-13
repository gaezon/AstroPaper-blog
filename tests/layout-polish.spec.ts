import { expect, test } from "@playwright/test";

const POST_CASES = [
  { locale: "zh-CN", path: "/posts/hoarder-app-replace-cubox/" },
  { locale: "en", path: "/en/posts/self-host-hoarder-replace-cubox/" },
];

const TOP_LEVEL_PATHS = [
  "/posts/",
  "/en/posts/",
  "/tags/",
  "/en/tags/",
  "/archives/",
  "/en/archives/",
  "/search/",
  "/en/search/",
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
  test("English punctuation loads only the Latin heading font", async ({
    page,
  }) => {
    await page.goto("/en/about/");
    const files = await page.evaluate(async () => {
      await document.fonts.load(
        '600 24px "Noto Serif SC"',
        "It’s here — finally…"
      );
      return performance
        .getEntriesByType("resource")
        .map(entry => new URL(entry.name).pathname)
        .filter(path => path.endsWith(".woff2"));
    });
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/\/latin[.]/);
  });

  test("preloads only the external WOFF2 files used by a mixed title", async ({
    page,
  }) => {
    await page.goto(POST_CASES[0].path);
    const preloads = page.locator('link[rel="preload"][as="font"]');
    await expect(preloads).toHaveCount(2);
    const assets = await page.evaluate(async () => {
      await document.fonts.ready;
      return performance.getEntriesByType("resource").map(entry => entry.name);
    });
    for (const link of await preloads.all()) {
      const href = await link.evaluate((el: HTMLLinkElement) => el.href);
      expect(new URL(href).pathname).toMatch(/\.woff2$/);
      expect(assets.filter(url => url === href)).toHaveLength(1);
    }
    await page.goto("/about/");
    await expect(preloads).toHaveCount(1);
    await expect(preloads).toHaveAttribute("href", /cjk.*woff2/);
  });

  for (const [home, locale, rssPath] of [
    ["/", "zh-CN", "/rss.xml"],
    ["/en/", "en", "/rss.en.xml"],
  ]) {
    test(`${rssPath} shares the homepage contact icon styling`, async ({
      page,
    }) => {
      await page.addInitScript(
        locale => localStorage.setItem("preferred-locale", locale),
        locale
      );
      await page.goto(home);
      const group = page.locator('#hero [role="group"]');
      const rss = group.getByRole("link", { name: "RSS" });
      await expect(rss).toHaveAttribute("href", rssPath);
      const iconStyle = (el: Element) => {
        const { width, height, stroke, strokeWidth } = getComputedStyle(el);
        return { width, height, stroke, strokeWidth };
      };
      expect(await rss.locator("svg").evaluate(iconStyle)).toEqual(
        await group.locator('a[href^="mailto:"] svg').evaluate(iconStyle)
      );
    });
  }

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

  for (const width of [320, 768, 1200]) {
    test(`list summaries fit the reading column at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() =>
        localStorage.setItem("preferred-locale", "zh-CN")
      );
      for (const path of ["/", "/posts/", "/en/", "/en/posts/"]) {
        await page.goto(path);
        const summary = page.locator("main li > p").first();
        await expect(summary).toBeVisible();
        await expect(page.locator("main li .post-meta svg")).toHaveCount(0);
        expect(
          await summary.evaluate(
            el =>
              el.getBoundingClientRect().height /
              parseFloat(getComputedStyle(el).lineHeight)
          )
        ).toBeLessThanOrEqual(width < 640 ? 3 : 2);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth)
        ).toBeLessThanOrEqual(width);
      }
    });
  }

  test("list headings stay close to the header and group the description with the title", async ({
    page,
  }) => {
    await page.goto("/posts/");
    for (const width of [375, 900]) {
      await page.setViewportSize({ width, height: 800 });
      const gaps = await page.evaluate(() => {
        const bounds = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const title = bounds("main h1");
        const description = bounds(".page-description");
        return {
          top: title.top - bounds("header").bottom,
          subtitle: description.top - title.bottom,
          article: bounds("main li h2").top - description.bottom,
        };
      });
      expect(gaps.top).toBeGreaterThan(gaps.subtitle);
      expect(gaps.top).toBeLessThanOrEqual(gaps.article);
      expect(gaps.article).toBeLessThanOrEqual(24);
    }
  });

  for (const path of TOP_LEVEL_PATHS) {
    test(`${path} renders a single h1 heading`, async ({ page }) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator('nav[aria-label="breadcrumb"]')).toHaveCount(0);
      await expect(page.locator("main h1")).toBeVisible();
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
});

test.describe("shared page styles", () => {
  test.use({ viewport: { width: 320, height: 780 } });

  for (const [base, expected] of [
    ["/", "隐私政策"],
    ["/en/", "Privacy Policy"],
  ]) {
    test(`${base} uses localized information page headings and stable tag links`, async ({
      page,
    }) => {
      await page.goto(base + "privacy/");
      const heading = page.locator("main h1");
      await expect(heading).toHaveText(expected);
      await expect(heading).toHaveCSS("font-family", /Noto Serif SC/);
      await page.goto(base + "tags/");
      const counts = await page
        .locator("main li a span[aria-hidden]")
        .evaluateAll(nodes => nodes.map(node => Number(node.textContent)));
      expect(counts.length).toBeGreaterThan(0);
      expect(counts.every(n => n > 0)).toBe(true);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
      const tag = page.locator("main li a").first();
      const label = tag.locator(":scope > span").first();
      await expect(label).toHaveCSS("font-size", "18px");
      await expect(label).toHaveCSS("font-weight", "600");
      await expect(label).toHaveCSS("font-family", /Noto Serif SC/);
      const before = await tag.boundingBox();
      await tag.hover();
      await tag.focus();
      expect(await tag.boundingBox()).toEqual(before);
      expect(before!.height).toBeGreaterThanOrEqual(44);
      const name = (await label.innerText()).trim();
      await tag.click();
      await expect(heading).toHaveText(name);
      await expect(page.locator("main .page-description")).toHaveCount(0);
      const parent = page.getByRole("main").getByRole("link", {
        name: base === "/" ? "所有标签" : "All Tags",
        exact: true,
      });
      await expect(parent).toHaveAttribute("href", base + "tags/");
      await parent.click();
      await expect(page).toHaveURL(new URL(base + "tags/", page.url()).href);
      await page.goto(base + "posts/2/");
      await expect(page.locator("main h1 + span")).toHaveText(
        base === "/" ? "第 2 页" : "Page 2"
      );
      await page.goto(base + "archives/");
      const year = page.locator("main h2").first();
      expect((await year.innerText()).trim()).toMatch(/^\d{4}$/);
      const rows = page.locator("main section li a");
      expect((await rows.first().locator("time").innerText()).trim()).toMatch(
        /^\d{2}\.\d{2}$/
      );
      await expect(page.locator("main li :is(.post-meta,p)")).toHaveCount(0);
      const times = await rows
        .locator("time")
        .evaluateAll(nodes =>
          nodes.map(node => Date.parse(node.getAttribute("datetime")!))
        );
      expect(times).toEqual([...times].sort((a, b) => b - a));
      await expect(
        page.locator("main section").first().locator("h2 + span")
      ).toContainText(
        String(await page.locator("main section").first().locator("li").count())
      );
      expect((await year.boundingBox())!.x).toEqual(
        (await heading.boundingBox())!.x
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(320);
    });
  }

  test("wide comparison tables scroll independently of the article", async ({
    page,
  }) => {
    await page.goto("/en/posts/ibkr-drip/");
    const table = page.getByRole("table").first();
    await expect(table.getByRole("columnheader").first()).toBeVisible();
    const wrapper = table.locator("..");
    await wrapper.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => wrapper.evaluate(el => el.scrollLeft))
      .toBeGreaterThan(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
  });
});
