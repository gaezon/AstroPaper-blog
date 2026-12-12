import { test, expect } from "@playwright/test";

const SITE = "https://blog.gaazeon.com";

test.describe("RSS feed metadata", () => {
  const feeds = [
    {
      path: "/rss.xml",
      language: "zh-CN",
      home: `${SITE}/`,
      // IBKR DRIP post: pubDatetime 2025-06-20T20:00+08:00, later edited (modDatetime 2026).
      editedPostLink: `${SITE}/posts/is-ibkr-drip-really-commission-free/`,
    },
    {
      path: "/rss.en.xml",
      language: "en",
      home: `${SITE}/en/`,
      editedPostLink: `${SITE}/en/posts/ibkr-drip/`,
    },
  ];

  for (const feed of feeds) {
    test(`${feed.path} shares the homepage contact icon styling`, async ({
      page,
    }) => {
      await page.addInitScript(
        locale => localStorage.setItem("preferred-locale", locale),
        feed.language
      );
      await page.goto(new URL(feed.home).pathname);
      const group = page.locator('#hero [role="group"]');
      const rss = group.getByRole("link", { name: "RSS" });
      await expect(rss).toHaveAttribute("href", feed.path);
      const iconStyle = (el: Element) => {
        const { width, height, stroke, strokeWidth } = getComputedStyle(el);
        return { width, height, stroke, strokeWidth };
      };
      expect(await rss.locator("svg").evaluate(iconStyle)).toEqual(
        await group.locator('a[href^="mailto:"] svg').evaluate(iconStyle)
      );
    });

    test(`${feed.path} declares locale, self link and stable pubDate`, async ({
      request,
    }) => {
      const response = await request.get(feed.path);
      expect(response.ok()).toBe(true);
      const xml = await response.text();

      expect(xml).toContain('xmlns:atom="http://www.w3.org/2005/Atom"');
      expect(xml).toContain(`<language>${feed.language}</language>`);
      expect(xml).toContain(
        `<atom:link href="${SITE}${feed.path}" rel="self" type="application/rss+xml"/>`
      );
      expect(xml).toMatch(
        new RegExp(
          `<channel><title>[^<]*</title><description>[^<]*</description><link>${feed.home}</link>`
        )
      );

      const editedItem = xml.match(
        new RegExp(
          `<item>(?:(?!</item>).)*<link>${feed.editedPostLink}</link>(?:(?!</item>).)*</item>`,
          "s"
        )
      )?.[0];
      expect(editedItem).toBeDefined();
      // Editing a post must not move its publication date forward.
      expect(editedItem).toContain(
        "<pubDate>Fri, 20 Jun 2025 12:00:00 GMT</pubDate>"
      );
      expect(editedItem).toContain("<category>");
      expect(xml).not.toContain("<category>others</category>");
    });
  }
});
