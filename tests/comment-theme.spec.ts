import { expect, test } from "@playwright/test";

for (const [locale, path, width, colorScheme] of [
  ["zh-CN", "/posts/hoarder-app-replace-cubox/", 375, "dark"],
  ["en", "/en/posts/self-host-hoarder-replace-cubox/", 320, "light"],
] as const) {
  test(`Twikoo fits the article and follows the ${colorScheme} theme (${locale})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(
      lang => localStorage.setItem("preferred-locale", lang),
      locale
    );
    // Exercise the bundled client without contacting the live comment service.
    await page.route("https://comment.gaazeon.com/**", route => {
      const reply = {
        id: "reply",
        nick: "Reader",
        master: true,
        created: Date.now(),
        comment: "<p>Thanks!</p>",
        replies: [],
      };
      return route.fulfill({
        json: {
          code: 0,
          config: {},
          count: 2,
          data: [
            {
              id: "root",
              nick: "Guest",
              created: Date.now(),
              comment: "<p>" + "a".repeat(90) + "</p>",
              replies: [reply],
            },
          ],
        },
      });
    });
    await page.goto(path);
    const root = page.locator("#tcomment");
    await root.scrollIntoViewIfNeeded();
    await expect(root.locator(".tk-replies .tk-content")).toContainText(
      "Thanks!"
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      colorScheme
    );
    const accent = await page.evaluate(() => {
      const swatch = document.createElement("span");
      swatch.style.color = "var(--accent)";
      document.body.append(swatch);
      const color = getComputedStyle(swatch).color;
      swatch.remove();
      return color;
    });
    const editor = root.locator("textarea").first();
    await editor.focus();
    await expect(editor).toHaveCSS("font-size", "16px");
    await expect(editor).toHaveCSS("border-color", accent);
    await expect(root.locator(".tk-sort-item.__active")).toHaveCSS(
      "color",
      accent
    );
    expect(await root.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(
      true
    );
  });
}

test("Twikoo keeps its base layout after navigating between posts and back", async ({
  page,
}) => {
  await page.route("https://comment.gaazeon.com/**", route =>
    route.fulfill({
      json: { code: 0, config: {}, data: [], count: 0 },
    })
  );
  const first = "/posts/hoarder-app-replace-cubox/";
  const second = "/posts/OBS-safe-broadcast-pitfalls/";
  const checkLayout = async (path: string) => {
    await page.waitForURL(url => url.pathname === path);
    // History changes the URL before Astro swaps out the previous article.
    const root = page.locator(`#tcomment[data-comment-path="${path}"]`);
    await root.scrollIntoViewIfNeeded();
    await expect(root.locator(".tk-meta-input").first()).toHaveCSS(
      "display",
      "flex"
    );
    await expect(page.locator("head style[data-twikoo]")).toHaveCount(1);
    await expect(root.locator(".tk-input__count").first()).toHaveCSS(
      "position",
      "absolute"
    );
  };
  await page.goto(first);
  await checkLayout(first);
  await page.locator('a[href="/posts/"]').first().click();
  await page.waitForURL("**/posts/");
  await page.locator(`a[href="${second}"]`).first().click();
  await checkLayout(second);
  await page.goBack();
  await page.waitForURL("**/posts/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/posts\/$/
  );
  await page.goBack();
  await checkLayout(first);
});
