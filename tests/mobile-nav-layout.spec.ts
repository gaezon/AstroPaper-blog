import { expect, test } from "@playwright/test";

test.describe("Mobile navigation layout", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("keeps the logo anchored and the opened menu centered", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "zh-CN");
    });
    await page.goto("/");

    const homeLink = page.locator('#top-nav-wrap a[aria-label="首页"]');
    const logoImage = homeLink.locator("img");
    await expect(logoImage).toBeVisible();
    await expect(logoImage).toHaveAttribute("alt", "");
    await expect(logoImage).toHaveAttribute("width", "50");
    await expect(logoImage).toHaveAttribute("height", "50");
    await expect(logoImage).toHaveAttribute("src", /dummy-logo/);
    await expect
      .poll(() =>
        logoImage.evaluate(
          el =>
            el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0
        )
      )
      .toBe(true);
    await expect(homeLink.locator(":scope > svg")).toHaveCount(0);

    const navMenu = page.locator("#nav-menu");
    const menuPanel = page.locator("#menu-panel");
    const menuButton = page.getByRole("button", { name: "菜单" });

    await expect(menuButton).toHaveAttribute("aria-controls", "nav-menu");
    await expect(menuButton).toHaveAttribute("type", "button");
    await menuButton.click();
    await expect(navMenu).toHaveAttribute("aria-hidden", "false");
    await expect(navMenu).toBeVisible();
    await expect(menuPanel).toBeVisible();
    await expect(page.locator("#menu-close")).toHaveAttribute("type", "button");

    const headerBox = await page.locator("#top-nav-wrap").boundingBox();
    const logoBox = await page.getByLabel("首页").boundingBox();
    const overlayBox = await navMenu.boundingBox();
    const menuBox = await menuPanel.boundingBox();

    expect(headerBox).not.toBeNull();
    expect(logoBox).not.toBeNull();
    expect(overlayBox).not.toBeNull();
    expect(menuBox).not.toBeNull();

    const headerCenter = headerBox!.x + headerBox!.width / 2;
    const menuCenter = menuBox!.x + menuBox!.width / 2;

    expect(logoBox!.y - headerBox!.y).toBeLessThanOrEqual(24);
    expect(overlayBox!.x).toBeCloseTo(0, 0);
    expect(overlayBox!.y).toBeCloseTo(0, 0);
    expect(overlayBox!.height).toBeGreaterThan(800);
    expect(Math.abs(menuCenter - headerCenter)).toBeLessThanOrEqual(2);

    await page.keyboard.press("Tab");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const menu = document.querySelector("#nav-menu");
          return Boolean(menu?.contains(document.activeElement));
        })
      )
      .toBe(true);

    await page.keyboard.press("Escape");
    await expect(navMenu).toBeHidden();
    await expect(page.locator("#menu-btn")).toHaveAttribute(
      "aria-expanded",
      "false"
    );
  });

  test("fills a tall mobile viewport and keeps short menus scrollable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 980 });
    await page.goto("/en/");
    await page.locator("#menu-btn").tap();
    const panel = page.locator("#menu-panel");
    const language = panel.getByRole("link", { name: "中文" });
    const menu = await panel.boundingBox();
    const items = await page.locator("#menu-items").boundingBox();
    const footer = await panel.locator("#reading-preferences").boundingBox();
    expect(menu!.height).toBeCloseTo(page.viewportSize()!.height, 0);
    expect(items!.width).toBeGreaterThan(menu!.width * 0.8);
    expect(items!.y + items!.height).toBeCloseTo(footer!.y, 0);
    expect(footer!.y + footer!.height).toBeCloseTo(menu!.y + menu!.height, 0);
    await expect(language).toBeInViewport({ ratio: 1 });
    const theme = panel.locator("#theme-btn");
    await expect(theme).toBeVisible();
    const initial = await page.locator("html").getAttribute("data-theme");
    await theme.tap();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-theme",
      initial!
    );
    await page.setViewportSize({ width: 390, height: 400 });
    await language.scrollIntoViewIfNeeded();
    await expect(language).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#menu-close")).toBeInViewport({ ratio: 1 });
    await page.locator("#menu-close").tap();
    await expect(panel).toBeHidden();
  });

  test("keeps article TOC controls underneath the opened menu overlay", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "zh-CN");
    });
    await page.goto("/posts/OBS-safe-broadcast-pitfalls/");

    const fab = page.locator("#post-fab button");
    await expect(fab).toBeVisible();
    const fabBox = await fab.boundingBox();
    expect(fabBox).not.toBeNull();

    await fab.click();
    await expect(page.locator("#toc-popover")).toBeVisible();
    await expect(page.locator("#toc-popover")).toHaveCSS("box-shadow", "none");

    await page.getByRole("button", { name: "菜单" }).click();
    await expect(page.locator("#nav-menu")).toBeVisible();
    await expect(page.locator("#toc-popover")).toBeHidden();

    const background = await page
      .locator("body")
      .evaluate(el => getComputedStyle(el).backgroundColor);
    for (const selector of ["#nav-menu", "#menu-panel"]) {
      const surface = page.locator(selector);
      await expect(surface).toHaveCSS("background-color", background);
      await expect(surface).toHaveCSS("backdrop-filter", "none");
      await expect(surface).toHaveCSS("box-shadow", "none");
    }

    const topLayerOwner = await page.evaluate(
      ({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        if (element?.closest("#nav-menu")) return "nav-menu";
        if (element?.closest("#post-fab")) return "post-fab";
        return element?.id ?? "";
      },
      {
        x: fabBox!.x + fabBox!.width / 2,
        y: fabBox!.y + fabBox!.height / 2,
      }
    );

    expect(topLayerOwner).toBe("nav-menu");
  });

  test("traps focus without throwing when Element.prototype.checkVisibility is unavailable", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.addInitScript(() => {
      window.localStorage.setItem("preferred-locale", "zh-CN");
      // Simulate older browsers without Element.prototype.checkVisibility
      delete (
        Element.prototype as {
          checkVisibility?: unknown;
        }
      ).checkVisibility;
    });
    await page.goto("/");

    const menuButton = page.getByRole("button", { name: "菜单" });
    await menuButton.click();
    await expect(page.locator("#nav-menu")).toBeVisible();
    await expect(page.locator("#menu-close")).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    const wrappedToLast = await page.evaluate(() => {
      const panel = document.querySelector("#menu-panel");
      return Boolean(
        panel?.contains(document.activeElement) &&
        document.activeElement?.id !== "menu-close"
      );
    });
    expect(wrappedToLast).toBe(true);

    await page.keyboard.press("Tab");
    await expect(page.locator("#menu-close")).toBeFocused();
    expect(pageErrors).toEqual([]);
  });
});
