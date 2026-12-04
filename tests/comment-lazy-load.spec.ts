import { expect, test, type Page } from "@playwright/test";

const TEST_POST_PATH = "/posts/hoarder-app-replace-cubox/";
const ENGLISH_TEST_POST_PATH = "/en/posts/self-host-hoarder-replace-cubox/";
const SECOND_POST_PATH = "/posts/OBS-safe-broadcast-pitfalls/";
type TwikooInitBehavior = "void" | "resolve" | "reject";

const getTwikooInitConfig = (page: Page) =>
  page.evaluate(() => {
    const calls = (
      window as unknown as {
        __twikooInitCalls?: Array<Record<string, unknown>>;
      }
    ).__twikooInitCalls;

    return calls?.at(-1) ?? null;
  });

async function clickAndWaitPath(
  page: Page,
  click: () => Promise<unknown>,
  pathname: string
) {
  await Promise.all([
    page.waitForURL(url => url.pathname === pathname),
    click(),
  ]);
}

async function waitForAnimationFrames(page: Page, frameCount = 2) {
  await page.evaluate(
    count =>
      new Promise<void>(resolve => {
        let remainingFrames = count;

        const tick = () => {
          remainingFrames -= 1;

          if (remainingFrames <= 0) {
            resolve();
            return;
          }

          requestAnimationFrame(tick);
        };

        requestAnimationFrame(tick);
      }),
    frameCount
  );
}

async function resetScrollBeforeNextPostNavigation(page: Page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await waitForAnimationFrames(page);
}

async function scrollUntilTwikooLoads(
  page: Page,
  getRequestCount: () => number
) {
  await expect
    .poll(
      async () => {
        const count = getRequestCount();
        if (count > 0) {
          return count;
        }

        await page.mouse.wheel(0, 900);
        await page.evaluate(
          () =>
            new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
        );
        return getRequestCount();
      },
      { timeout: 10_000 }
    )
    .toBe(1);
}

async function mockTwikooScript(page: Page, delayMs = 0) {
  let twikooRequestCount = 0;

  // Dev serves node_modules/twikoo/dist/twikoo.min.js; builds emit
  // /_astro/twikoo.min.<hash>.js.
  await page.route(
    /twikoo(?:\.min)?(?:\.[\w-]+)?\.js(?:\?.*)?$/,
    async route => {
      twikooRequestCount += 1;

      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }

      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: {
          "access-control-allow-origin": "*",
          "cross-origin-resource-policy": "cross-origin",
        },
        body: `
        window.twikoo = {
          init: function init(config) {
            window.__twikooInitCalls = window.__twikooInitCalls || [];
            window.__twikooInitCalls.push(config);
          }
        };
      `,
      });
    }
  );

  return {
    getRequestCount: () => twikooRequestCount,
  };
}

async function mockTwikooGlobal(
  page: Page,
  initBehavior: TwikooInitBehavior = "void"
) {
  await page.addInitScript(behavior => {
    const testWindow = window as unknown as {
      twikoo?: {
        init: (config: Record<string, unknown>) => void | Promise<unknown>;
      };
      __twikooInitCalls?: Array<Record<string, unknown>>;
    };

    testWindow.twikoo = {
      init: config => {
        testWindow.__twikooInitCalls = testWindow.__twikooInitCalls || [];
        testWindow.__twikooInitCalls.push(config);

        if (behavior === "resolve") {
          return new Promise(resolve => setTimeout(resolve, 100));
        }

        if (behavior === "reject") {
          return Promise.reject(new Error("Twikoo init failed"));
        }
      },
    };
  }, initBehavior);
}

test.describe("Twikoo initialization", () => {
  test("keeps the loading state until async init resolves", async ({
    page,
  }) => {
    await mockTwikooGlobal(page, "resolve");

    await page.goto(TEST_POST_PATH);

    const commentsContainer = page.locator("#tcomment");
    await page.locator("[data-comment-load-trigger]").dispatchEvent("click");

    await expect.poll(() => getTwikooInitConfig(page)).not.toBeNull();
    await expect(commentsContainer).toHaveAttribute("aria-busy", "true");
    await expect(commentsContainer).not.toHaveAttribute("aria-busy", "true");
  });

  test("shows an error when async init rejects", async ({ page }) => {
    await mockTwikooGlobal(page, "reject");

    await page.goto(TEST_POST_PATH);

    const commentsContainer = page.locator("#tcomment");
    await page.locator("[data-comment-load-trigger]").dispatchEvent("click");

    await expect(commentsContainer).toHaveText(
      "评论系统加载失败，请稍后重试。"
    );
    await expect(commentsContainer).not.toHaveAttribute("aria-busy", "true");
    await expect(commentsContainer).toHaveAttribute("role", "status");
  });
});

test.describe("Twikoo lazy-load triggers", () => {
  test("passes the Chinese placeholder to Twikoo", async ({ page }) => {
    await mockTwikooGlobal(page);

    await page.goto(TEST_POST_PATH);
    const loadButton = page.locator("[data-comment-load-trigger]");
    await expect(loadButton).toBeVisible();
    await loadButton.dispatchEvent("click");

    await expect
      .poll(() => getTwikooInitConfig(page))
      .toMatchObject({
        placeholder: "可输入 QQ 邮箱显示 QQ 头像，也可匿名评论。",
      });
  });

  test("passes the English placeholder to Twikoo", async ({ page }) => {
    await mockTwikooGlobal(page);

    await page.goto(ENGLISH_TEST_POST_PATH);
    const loadButton = page.locator("[data-comment-load-trigger]");
    await expect(loadButton).toBeVisible();
    await loadButton.dispatchEvent("click");

    await expect
      .poll(() => getTwikooInitConfig(page))
      .toMatchObject({
        placeholder:
          "Enter a QQ email to show a QQ avatar, or comment anonymously.",
      });
  });

  test("loads only after click interaction", async ({ page }) => {
    const twikooMock = await mockTwikooScript(page, 150);

    await page.goto(TEST_POST_PATH);

    const commentsContainer = page.locator("#tcomment");
    const loadButton = page.locator("[data-comment-load-trigger]");

    await expect(loadButton).toBeVisible();
    expect(twikooMock.getRequestCount()).toBe(0);

    await loadButton.dispatchEvent("click");

    await expect(commentsContainer).toHaveAttribute("aria-busy", "true");
    await expect(page.locator("[data-comment-trigger-ui]")).toHaveCount(0);
    await expect(page.locator('link[data-twikoo-style="true"]')).toHaveCount(0);

    await expect.poll(() => twikooMock.getRequestCount()).toBe(1);
  });

  test("loads the Twikoo script from the site origin", async ({ page }) => {
    const twikooMock = await mockTwikooScript(page);

    await page.goto(TEST_POST_PATH);
    await page.locator("[data-comment-load-trigger]").dispatchEvent("click");
    await expect.poll(() => twikooMock.getRequestCount()).toBe(1);

    const scriptSrc = await page
      .locator('script[data-twikoo-script="true"]')
      .getAttribute("src");
    expect(new URL(scriptSrc ?? "", page.url()).origin).toBe(
      new URL(page.url()).origin
    );
  });

  test("loads automatically when scrolling near comments section", async ({
    page,
  }) => {
    const twikooMock = await mockTwikooScript(page);

    await page.goto(TEST_POST_PATH);

    const loadButton = page.locator("[data-comment-load-trigger]");

    await expect(loadButton).toBeVisible();
    expect(twikooMock.getRequestCount()).toBe(0);

    await scrollUntilTwikooLoads(page, twikooMock.getRequestCount);
    await expect(page.locator("[data-comment-trigger-ui]")).toHaveCount(0);
    await expect(page.locator('link[data-twikoo-style="true"]')).toHaveCount(0);
  });

  test("auto trigger still works after return and navigating to another post", async ({
    page,
  }) => {
    const twikooMock = await mockTwikooScript(page);

    await page.goto(TEST_POST_PATH);

    await clickAndWaitPath(
      page,
      () => page.locator("#back-button").click(),
      "/"
    );

    await clickAndWaitPath(
      page,
      () => page.locator('a[href="/posts/"]').first().click(),
      "/posts/"
    );

    await clickAndWaitPath(
      page,
      () => page.locator(`a[href="${SECOND_POST_PATH}"]`).first().click(),
      SECOND_POST_PATH
    );

    const commentRoot = page.locator('[data-comment-root="true"]');
    await expect(commentRoot).toHaveCount(1);

    expect(twikooMock.getRequestCount()).toBe(0);

    await scrollUntilTwikooLoads(page, twikooMock.getRequestCount);
    await expect(page.locator("[data-comment-trigger-ui]")).toHaveCount(0);
    await expect(page.locator('link[data-twikoo-style="true"]')).toHaveCount(0);
  });

  test("auto trigger works in posts list -> post -> back -> post flow", async ({
    page,
  }) => {
    const twikooMock = await mockTwikooScript(page);

    await page.goto("/posts/");
    await clickAndWaitPath(
      page,
      () => page.locator(`a[href="${TEST_POST_PATH}"]`).first().click(),
      TEST_POST_PATH
    );

    await Promise.all([
      page.waitForURL(url => url.pathname === "/posts/"),
      page.goBack(),
    ]);

    await resetScrollBeforeNextPostNavigation(page);

    await clickAndWaitPath(
      page,
      () => page.locator(`a[href="${SECOND_POST_PATH}"]`).first().click(),
      SECOND_POST_PATH
    );

    expect(twikooMock.getRequestCount()).toBe(0);

    await scrollUntilTwikooLoads(page, twikooMock.getRequestCount);
    await expect(page.locator("[data-comment-trigger-ui]")).toHaveCount(0);
    await expect(page.locator('link[data-twikoo-style="true"]')).toHaveCount(0);
  });
});
