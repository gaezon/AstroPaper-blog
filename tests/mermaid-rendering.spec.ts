import { test, expect, type Page } from "@playwright/test";

/**
 * Mermaid Build-Time Rendering Tests
 *
 * These tests verify that Mermaid diagrams are correctly rendered at build time
 * using rehype-mermaid with the img-svg strategy and dark mode support via
 * <picture> elements.
 *
 * Key differences from client-side rendering:
 * - No JavaScript required for rendering
 * - Dark mode uses <picture> + <source media="(prefers-color-scheme: dark)">
 * - SVGs are inline data URIs in <img> tags
 */

// Shared test configuration
const TEST_POST_PATH = "/posts/OBS-safe-broadcast-pitfalls/";
// Minimum expected SVG data URI length to verify rendering
const MIN_SVG_DATA_LENGTH = 100;
const shouldRenderMermaidAtBuildTime = !!process.env.GITHUB_ACTIONS;

test.describe("Milestone timelines", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  for (const path of ["/milestones/", "/en/milestones/"]) {
    test(`keeps the timeline readable and described on ${path}`, async ({
      page,
    }) => {
      await page.goto(path);
      const diagram = page.locator(
        shouldRenderMermaidAtBuildTime
          ? 'picture img[id^="mermaid-"]'
          : ".mermaid-dev-preview svg"
      );
      await expect(diagram).toBeVisible({ timeout: 15000 });
      const years = /2023.*2024.*2025.*2026.*Anthropic/;
      if (shouldRenderMermaidAtBuildTime) {
        await expect(diagram).toHaveAttribute("alt", years);
      } else {
        await expect(diagram.locator("desc")).toHaveText(years);
        await expect(diagram.locator(".milestone strong")).toHaveCount(4);
        await expect(diagram.locator(".milestone").last()).toContainText(
          "Anthropic"
        );
      }

      const bounds = await diagram.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
        page.viewportSize()!.width
      );
      expect(bounds!.height).toBeLessThan(page.viewportSize()!.height);
    });
  }
});

test.describe("Mermaid Build-Time Rendering", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Build-time Mermaid rendering is disabled outside GitHub Actions."
  );

  test.beforeEach(async ({ page }) => {
    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("load");
  });

  test("should render mermaid diagrams as <picture> elements with inline SVG", async ({
    page,
  }) => {
    // Find picture elements containing mermaid diagrams
    const pictureElements = page.locator("picture");
    const count = await pictureElements.count();

    // Should have at least one mermaid diagram
    expect(count).toBeGreaterThanOrEqual(1);

    // Check the first picture element
    const picture = pictureElements.first();

    // Should have dark mode source (source elements are not visible in DOM)
    const darkSource = picture.locator("source[media]");
    await expect(darkSource).toHaveCount(1);

    // Source should have SVG data URI
    const srcset = await darkSource.getAttribute("srcset");
    expect(srcset).toContain("data:image/svg+xml");
    expect(srcset?.length).toBeGreaterThan(MIN_SVG_DATA_LENGTH);

    // Should have light mode img as fallback
    const img = picture.locator("img");
    await expect(img).toBeVisible();

    const src = await img.getAttribute("src");
    expect(src).toContain("data:image/svg+xml");
    expect(src?.length).toBeGreaterThan(MIN_SVG_DATA_LENGTH);
  });

  test("should have proper dimensions on mermaid images", async ({ page }) => {
    const picture = page.locator("picture").first();
    const img = picture.locator("img");

    await expect(img).toBeVisible();

    // Should have width and height attributes
    const width = await img.getAttribute("width");
    const height = await img.getAttribute("height");

    expect(width).toBeTruthy();
    expect(height).toBeTruthy();
    expect(parseInt(width!)).toBeGreaterThan(0);
    expect(parseInt(height!)).toBeGreaterThan(0);
  });

  test("should have different SVG content for light and dark sources", async ({
    page,
  }) => {
    const picture = page.locator("picture").first();

    // Get dark mode source (source elements are not visible)
    const darkSource = picture.locator("source[media]");
    await expect(darkSource).toHaveCount(1);
    const darkSrcset = await darkSource.getAttribute("srcset");

    // Get light mode img
    const img = picture.locator("img");
    const lightSrc = await img.getAttribute("src");

    // They should be different (different theme colors)
    expect(darkSrcset).not.toBe(lightSrc);
  });

  test("should display correct SVG based on color scheme preference", async ({
    page,
  }) => {
    // Emulate dark color scheme
    await page.emulateMedia({ colorScheme: "dark" });

    const picture = page.locator("picture").first();
    await expect(picture).toBeVisible();

    // In dark mode, the browser should use the dark source
    // We can verify by checking the picture element is rendered correctly
    const img = picture.locator("img");
    await expect(img).toBeVisible();
  });

  test("should handle light color scheme preference", async ({ page }) => {
    // Emulate light color scheme
    await page.emulateMedia({ colorScheme: "light" });

    const picture = page.locator("picture").first();
    await expect(picture).toBeVisible();

    const img = picture.locator("img");
    await expect(img).toBeVisible();
  });
});

test.describe("Mermaid No Client-Side JavaScript", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Outside GitHub Actions the client-side fallback renderer is active by design."
  );

  test("should not load mermaid.min.js", async ({ page }) => {
    const mermaidRequests: string[] = [];

    page.on("request", request => {
      if (request.url().includes("mermaid")) {
        mermaidRequests.push(request.url());
      }
    });

    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("load");

    // Should not have any requests for mermaid JavaScript
    expect(mermaidRequests).toHaveLength(0);
  });

  test("should not have MermaidClient console logs", async ({ page }) => {
    const mermaidLogs: string[] = [];

    page.on("console", msg => {
      if (msg.text().includes("MermaidClient")) {
        mermaidLogs.push(msg.text());
      }
    });

    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("load");

    // Should not have any MermaidClient logs (no client-side rendering)
    expect(mermaidLogs).toHaveLength(0);
  });
});

test.describe("Mermaid Multiple Diagrams", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Build-time Mermaid rendering is disabled outside GitHub Actions."
  );

  test("should render multiple diagrams on the same page", async ({ page }) => {
    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("load");

    const pictures = page.locator("picture");
    const count = await pictures.count();

    // Verify each diagram has proper structure
    for (let i = 0; i < count; i++) {
      const picture = pictures.nth(i);

      // Should have dark source (source elements are not visible)
      const darkSource = picture.locator("source[media]");
      await expect(darkSource).toHaveCount(1);

      // Should have img fallback
      const img = picture.locator("img");
      await expect(img).toBeVisible();
    }
  });

  test("should have unique IDs for each mermaid diagram", async ({ page }) => {
    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("load");

    const pictures = page.locator("picture");
    const count = await pictures.count();

    if (count > 1) {
      const ids: Set<string | null> = new Set();

      for (let i = 0; i < count; i++) {
        const source = pictures.nth(i).locator("source").first();
        const id = await source.getAttribute("id");
        if (id) {
          expect(ids.has(id)).toBe(false); // Should be unique
          ids.add(id);
        }
      }
    }
  });
});

test.describe("Mermaid Performance", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Build-time Mermaid rendering is disabled outside GitHub Actions."
  );

  test("should render diagrams without JavaScript blocking", async ({
    page,
  }) => {
    // Disable JavaScript
    await page.route("**/*.js", route => route.abort());

    await page.goto(TEST_POST_PATH);
    await page.waitForLoadState("domcontentloaded");

    // Diagrams should still be visible even without JavaScript
    const picture = page.locator("picture").first();
    await expect(picture).toBeVisible({ timeout: 5000 });

    const img = picture.locator("img");
    await expect(img).toBeVisible({ timeout: 5000 });
  });
});

test.describe("Mermaid accessible descriptions", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Build-time alt text is only produced when rehype-mermaid runs."
  );

  const diagrams = [
    {
      path: "/posts/is-ibkr-drip-really-commission-free/",
      alt: "交易明细按美分显示为零，现金余额按日汇总高精度费用后取整，因此可能出现实际扣款。",
      zoomLabel: "查看图片",
    },
    {
      path: "/en/posts/ibkr-drip/",
      alt: "Transaction details round the commission to $0.00, while the cash balance aggregates the high-precision fee by day and then rounds to cents, so a real charge may appear.",
      zoomLabel: "Zoom image",
    },
    {
      path: "/posts/OBS-safe-broadcast-pitfalls/",
      alt: "发送端将音视频延时 20 秒，播出端接收内网流，可在推向平台前静音或切换场景。",
      zoomLabel: "查看图片",
    },
    {
      path: "/en/posts/obs-live-streaming-safe-broadcast-delay-pitfalls/",
      alt: "The sender delays the stream by 20 seconds. The receiver can mute it or switch scenes before streaming to the platform.",
      zoomLabel: "Zoom image",
    },
  ] as const;

  for (const diagram of diagrams) {
    test(`exposes an independent description on ${diagram.path}`, async ({
      page,
    }) => {
      await page.goto(diagram.path);

      const img = page.locator('picture img[id^="mermaid-"]');
      await expect(img).toHaveCount(1);
      await expect(img).toHaveAttribute("alt", diagram.alt);
      await expect(img).toHaveAttribute(
        "aria-label",
        `${diagram.zoomLabel}: ${diagram.alt}`
      );
    });
  }
});

test.describe("Mermaid build-time narrow lightbox", () => {
  test.skip(
    !shouldRenderMermaidAtBuildTime,
    "Build-time Mermaid images are only produced when rehype-mermaid runs."
  );

  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });

  test("opens, zooms, and closes a branching diagram", async ({ page }) => {
    await page.goto("/posts/is-ibkr-drip-really-commission-free/");

    const img = page.locator('picture img[id^="mermaid-"]');
    await expect(img).toBeVisible();
    await img.click();

    const dialog = page.getByRole("dialog", { name: /图片预览/u });
    await expect(dialog).toBeVisible();
    const preview = dialog.locator("img");
    await expect(preview).toBeVisible();
    await expect(
      page.getByRole("button", { name: "关闭图片预览" })
    ).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "关闭图片预览" })
    ).toBeFocused();

    const box = await preview.boundingBox();
    expect(box).not.toBeNull();
    const point = {
      x: box!.x + box!.width / 2,
      y: box!.y + box!.height / 2,
    };
    await page.touchscreen.tap(point.x, point.y);
    await page.touchscreen.tap(point.x, point.y);
    await expect(preview).toHaveAttribute("style", /scale\(2\)/);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(img).toBeFocused();
  });
});

test.describe("Mermaid Client-Side Fallback (non-CI)", () => {
  test.skip(
    shouldRenderMermaidAtBuildTime,
    "In GitHub Actions diagrams are rendered at build time; the fallback is disabled."
  );

  test("should render raw mermaid code blocks into SVG in the browser", async ({
    page,
  }) => {
    await page.goto(TEST_POST_PATH);

    const containers = page.locator(".mermaid-dev-preview");
    await expect(containers.first()).toBeVisible();

    const svg = containers.first().locator("svg");
    await expect(svg).toBeVisible({ timeout: 15000 });

    // No raw mermaid code blocks should remain
    await expect(page.locator("pre > code.language-mermaid")).toHaveCount(0);
  });

  test("should re-render diagrams when the theme is toggled", async ({
    page,
  }) => {
    await page.goto(TEST_POST_PATH);

    const svg = page.locator(".mermaid-dev-preview svg").first();
    await expect(svg).toBeVisible({ timeout: 15000 });
    const initialTheme = await page.locator("html").getAttribute("data-theme");

    await page.locator("#theme-btn").click();

    await expect(page.locator("html")).not.toHaveAttribute(
      "data-theme",
      initialTheme ?? ""
    );
    // Diagram should still be rendered after the theme-driven re-render
    await expect(page.locator(".mermaid-dev-preview svg").first()).toBeVisible({
      timeout: 15000,
    });
  });

  const mermaidSource = (page: Page) =>
    page.locator(
      'pre > code.language-mermaid, pre[data-language="mermaid"] > code'
    );

  function isMermaidLibraryRequest(url: string) {
    return (
      /\/mermaid(?:\.|@|\/)/.test(url) && !url.includes("mermaid-dev-preview")
    );
  }

  test("keeps the diagram source visible until rendering succeeds", async ({
    page,
  }) => {
    let release = () => {};
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    const blocked: string[] = [];

    await page.route(/\/mermaid(?:\.|@|\/)/, async route => {
      const url = route.request().url();
      if (!isMermaidLibraryRequest(url)) {
        await route.continue();
        return;
      }
      blocked.push(url);
      await gate;
      await route.continue();
    });

    await page.goto(TEST_POST_PATH);

    const source = mermaidSource(page);
    await expect(source.first()).toBeVisible();
    await expect(source.first()).not.toHaveText(/^\s*$/);
    expect(blocked.length).toBeGreaterThan(0);

    release();

    await expect(page.locator(".mermaid-dev-preview svg").first()).toBeVisible({
      timeout: 15000,
    });
    await expect(source).toHaveCount(0);
  });

  test("keeps the diagram source when the Mermaid module fails to load", async ({
    page,
  }) => {
    await page.route(/\/mermaid(?:\.|@|\/)/, route => {
      if (!isMermaidLibraryRequest(route.request().url())) {
        return route.continue();
      }
      return route.abort();
    });

    await page.goto(TEST_POST_PATH);

    const source = mermaidSource(page);
    await expect(source.first()).toBeVisible();
    await expect
      .poll(async () => source.count(), { timeout: 5000 })
      .toBeGreaterThan(0);
    await expect(source.first()).not.toHaveText(/^\s*$/);
    await expect(page.locator(".mermaid-dev-preview svg")).toHaveCount(0);
  });

  test("renders cached diagrams on reload without requesting Mermaid library", async ({
    page,
  }) => {
    // First visit populates client cache
    await page.goto(TEST_POST_PATH);
    await expect(page.locator(".mermaid-dev-preview svg").first()).toBeVisible({
      timeout: 15000,
    });

    // Block all Mermaid library module requests on subsequent load
    const mermaidLibRequests: string[] = [];
    await page.route(/\/mermaid(?:\.|@|\/)/, route => {
      const url = route.request().url();
      if (!isMermaidLibraryRequest(url)) {
        return route.continue();
      }
      mermaidLibRequests.push(url);
      return route.abort();
    });

    await page.reload();

    await expect(page.locator(".mermaid-dev-preview svg").first()).toBeVisible({
      timeout: 5000,
    });
    await expect(mermaidSource(page)).toHaveCount(0);
    expect(mermaidLibRequests).toHaveLength(0);
  });

  function diagramPalette(page: Page) {
    return page
      .locator(".mermaid-dev-preview svg")
      .first()
      .evaluate(svg => {
        const nodes = svg.querySelectorAll(".node rect, .node polygon");
        return [...nodes]
          .slice(0, 6)
          .map(node => getComputedStyle(node).fill)
          .join(" ");
      });
  }

  test("matches the last selected theme after a rapid toggle", async ({
    page,
  }) => {
    await page.goto(TEST_POST_PATH);
    await expect(page.locator(".mermaid-dev-preview svg").first()).toBeVisible({
      timeout: 15000,
    });

    const initialTheme = await page.locator("html").getAttribute("data-theme");
    expect(initialTheme === "light" || initialTheme === "dark").toBeTruthy();
    const initialPalette = await diagramPalette(page);
    expect(initialPalette).not.toBe("");

    await page.locator("#theme-btn").click();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-theme",
      initialTheme ?? ""
    );
    await expect
      .poll(() => diagramPalette(page), { timeout: 15000 })
      .not.toBe(initialPalette);

    await page.locator("#theme-btn").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      initialTheme ?? ""
    );
    await expect
      .poll(() => diagramPalette(page), { timeout: 15000 })
      .toBe(initialPalette);

    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>("#theme-btn");
      button?.click();
      button?.click();
    });

    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      initialTheme ?? ""
    );
    // A stale in-flight render can still be on the previous palette when this
    // assertion starts. Wait until the visible fills have matched the final
    // theme for a full second, so a render that lands late cannot pass.
    await page.evaluate(() => {
      delete (window as Window & { __mermaidThemeCheck?: unknown })
        .__mermaidThemeCheck;
    });
    await page.waitForFunction(
      expected => {
        const svg = document.querySelector(".mermaid-dev-preview svg");
        if (!svg) return false;
        const fills = [...svg.querySelectorAll(".node rect, .node polygon")]
          .slice(0, 6)
          .map(node => getComputedStyle(node).fill)
          .join(" ");
        const now = performance.now();
        const view = window as Window & {
          __mermaidThemeCheck?: { fills: string | null; since: number };
        };
        const state = view.__mermaidThemeCheck ?? { fills: null, since: now };
        if (state.fills !== fills) {
          state.fills = fills;
          state.since = now;
        }
        view.__mermaidThemeCheck = state;
        return state.fills === expected && now - state.since >= 1000;
      },
      initialPalette,
      { timeout: 15000 }
    );
  });
});
