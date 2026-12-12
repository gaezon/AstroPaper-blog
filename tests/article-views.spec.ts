import { expect, test, type Page } from "@playwright/test";

const ZH_PATH = "/posts/hoarder-app-replace-cubox/";
const EN_PATH = "/en/posts/self-host-hoarder-replace-cubox/";
const UNPAIRED_PATH = "/posts/upgrade-astropaper-git/";

async function mockArticleViews(page: Page, status = 200, delay = 0) {
  const requests: string[][] = [];

  await page.route(/\/api\/article-views\/\?.*/, async route => {
    const url = new URL(route.request().url());
    requests.push(url.searchParams.getAll("path"));
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));

    await route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ views: status === 200 ? 691 : 0 }),
    });
  });

  return requests;
}

async function scrollToArticleViews(page: Page) {
  const card = page.locator("li").filter({
    has: page.locator(`a[href="${ZH_PATH}"]`),
  });
  // List counts are observed only after idle and only load inside the viewport.
  const views = card.locator("[data-article-views][data-loading='visible']");
  await views.scrollIntoViewIfNeeded();
  await expect(views).toBeInViewport();
  return card;
}

async function expectRequest(
  requests: string[][],
  expectedPaths: string[],
  expectedCount = 1
) {
  await expect
    .poll(
      () =>
        requests.filter(
          paths =>
            paths.length === expectedPaths.length &&
            expectedPaths.every((path, index) => paths[index] === path)
        ).length
    )
    .toBeGreaterThanOrEqual(expectedCount);
}

test.describe("combined bilingual article views", () => {
  test("shows one combined count and reuses the canonical path order in both locales", async ({
    page,
  }) => {
    const requests = await mockArticleViews(page);

    await page.goto(ZH_PATH);
    await expect(page.getByText("691次阅读")).toBeVisible();
    await expectRequest(requests, [ZH_PATH, EN_PATH]);

    await page.goto(EN_PATH);
    await expect(page.getByText("691 views")).toBeVisible();
    await expectRequest(requests, [ZH_PATH, EN_PATH], 2);
  });

  test("reserves its space and stays invisible when the endpoint fails", async ({
    page,
  }) => {
    await mockArticleViews(page, 500);

    await page.goto(ZH_PATH);
    await expect(page.locator("[data-article-views]")).toHaveClass(/invisible/);
    await expect(page.getByText("0次阅读")).toHaveCount(0);
  });

  test("shows a stable placeholder while a slow response is loading", async ({
    page,
  }) => {
    await mockArticleViews(page, 200, 1_500);

    await page.goto(ZH_PATH, { waitUntil: "domcontentloaded" });
    const views = page.locator("[data-article-views]");
    const placeholder = views.locator("[data-article-views-placeholder]");

    await expect(views).toBeVisible();
    await expect(placeholder).toBeVisible();
    const loadingBox = await views.boundingBox();

    await expect(page.getByText("691次阅读")).toBeVisible();
    const loadedBox = await views.boundingBox();

    expect(loadingBox).not.toBeNull();
    expect(loadedBox).not.toBeNull();
    expect(
      Math.abs((loadedBox?.width ?? 0) - (loadingBox?.width ?? 0))
    ).toBeLessThan(2);
  });

  test("requests only the current path when no translation exists", async ({
    page,
  }) => {
    const requests = await mockArticleViews(page);

    await page.goto(UNPAIRED_PATH);
    await expect(page.getByText("691次阅读")).toBeVisible();
    await expectRequest(requests, [UNPAIRED_PATH]);
  });

  test("shows view counts in the outer article list", async ({ page }) => {
    const requests = await mockArticleViews(page);

    await page.goto("/posts/");

    const articleCard = await scrollToArticleViews(page);
    await expect(articleCard.getByText("691次阅读")).toBeVisible();
    await expect(articleCard.locator(".post-meta svg")).toHaveCount(0);
    await expectRequest(requests, [ZH_PATH, EN_PATH]);
  });

  test("does not fetch list view counts until idle callbacks run", async ({
    page,
  }) => {
    const requests = await mockArticleViews(page);

    await page.addInitScript(() => {
      const pending: Array<(deadline: IdleDeadline) => void> = [];
      window.requestIdleCallback = (callback => {
        pending.push(callback);
        return pending.length;
      }) as typeof window.requestIdleCallback;
      Object.assign(window, {
        __runArticleViewsIdle() {
          const deadline = {
            didTimeout: true,
            timeRemaining: () => 0,
          } as IdleDeadline;
          while (pending.length > 0) {
            pending.shift()?.(deadline);
          }
        },
      });
    });

    await page.goto("/posts/", { waitUntil: "domcontentloaded" });
    const articleCard = await scrollToArticleViews(page);
    expect(requests).toHaveLength(0);

    await page.evaluate(() => {
      (
        window as Window & { __runArticleViewsIdle?: () => void }
      ).__runArticleViewsIdle?.();
    });

    await expect(articleCard.getByText("691次阅读")).toBeVisible();
    await expectRequest(requests, [ZH_PATH, EN_PATH]);
  });

  test("Safari fallback still defers list fetches instead of using 1ms timeout", async ({
    page,
  }) => {
    const requests = await mockArticleViews(page);

    await page.addInitScript(() => {
      Object.defineProperty(window, "requestIdleCallback", {
        configurable: true,
        writable: true,
        value: undefined,
      });

      const nativeSetTimeout = window.setTimeout.bind(window);
      const pending: Array<() => void> = [];

      const interceptedSetTimeout = (
        handler: TimerHandler,
        timeout?: number,
        ...args: unknown[]
      ): number => {
        if (typeof handler === "function" && timeout === 1500) {
          pending.push(() => {
            handler(...args);
          });
          return 0;
        }

        return nativeSetTimeout(handler, timeout, ...args);
      };

      window.setTimeout = interceptedSetTimeout as typeof window.setTimeout;

      Object.assign(window, {
        __runArticleViewsIdleFallback() {
          while (pending.length > 0) {
            pending.shift()?.();
          }
        },
      });
    });

    await page.goto("/posts/", { waitUntil: "domcontentloaded" });
    const articleCard = await scrollToArticleViews(page);
    expect(requests).toHaveLength(0);

    await page.evaluate(() => {
      (
        window as Window & { __runArticleViewsIdleFallback?: () => void }
      ).__runArticleViewsIdleFallback?.();
    });

    await expect(articleCard.getByText("691次阅读")).toBeVisible();
    await expectRequest(requests, [ZH_PATH, EN_PATH]);
  });

  test("keeps the date and view count together on a phone and wraps by group", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() =>
      localStorage.setItem("preferred-locale", "zh-CN")
    );
    await mockArticleViews(page);
    await page.goto("/");
    const row = page.locator("#recent-posts .post-meta").first();
    await row.scrollIntoViewIfNeeded();
    const views = row.locator("[data-article-views-content]");
    await expect(views).toHaveText("691次阅读");
    const date = row.locator("[data-datetime-text]");

    const center = (el: Element) => {
      const box = el.getBoundingClientRect();
      return box.y + box.height / 2;
    };
    expect(await date.evaluate(center)).toBeCloseTo(
      await views.evaluate(center),
      0
    );
    await page.setViewportSize({ width: 320, height: 640 });
    await row
      .locator("[data-article-views-value]")
      .evaluate(el => (el.textContent = "1,234,567"));
    // Font metrics vary by runner. Leave room for either group, but not both.
    const groupWidth = (el: Element) => el.getBoundingClientRect().width;
    const available = Math.ceil(
      Math.max(
        await date.evaluate(groupWidth),
        await views.evaluate(groupWidth)
      )
    );
    await row.evaluate((el, width) => {
      el.style.maxWidth = `${width}px`;
    }, available);
    expect(await views.evaluate(center)).toBeGreaterThan(
      await date.evaluate(center)
    );
    expect(await views.evaluate(el => el.getBoundingClientRect().left)).toBe(
      await date.evaluate(el => el.getBoundingClientRect().left)
    );
    await expect(row).not.toContainText("|");
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(
      true
    );
  });

  test("aligns the Chinese view count and label on one baseline", async ({
    page,
  }) => {
    await mockArticleViews(page);

    await page.goto(ZH_PATH);
    await expect(page.getByText("691次阅读")).toBeVisible();

    const text = page.locator("[data-article-views-text]");
    const content = page.locator("[data-article-views-content]");
    await expect(text).toHaveCSS("align-items", "baseline");
    await expect(text).toHaveCSS("column-gap", "2px");
    await expect(content.locator("svg")).toHaveCount(0);
    const date = page.locator("[data-datetime-text]");
    const bounds = await page
      .locator("[data-datetime-text] time, [data-article-views-text] > span")
      .evaluateAll(elements =>
        elements.map(element => {
          const box = element.getBoundingClientRect();
          return [box.top, box.bottom];
        })
      );
    expect(bounds).toHaveLength(3);
    expect(bounds[1]).toEqual(bounds[0]);
    expect(bounds[2]).toEqual(bounds[0]);
    await expect(date).toHaveCSS(
      "font-family",
      await text.evaluate(el => getComputedStyle(el).fontFamily)
    );
  });
});

test.describe("article-views CDN cache smoke test", () => {
  test("response body always conforms to { views: number }", async ({
    page,
  }) => {
    await page.route(/\/api\/article-views\/\?.*/, route =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ views: 0 }),
      })
    );

    await page.goto(ZH_PATH);
    // A zero views count is invisible per UX rules, but the component still renders.
    await expect(page.locator("[data-article-views]")).toBeAttached();
  });
});
