import { describe, expect, it } from "vitest";
import { shouldIncludeInSitemap } from "@/utils/sitemap-filter";

const SITE = "https://blog.gaazeon.com";

describe("shouldIncludeInSitemap", () => {
  it.each(["/translation-not-found/", "/en/translation-not-found/"])(
    "excludes the noindex utility page %s",
    pathname => {
      expect(
        shouldIncludeInSitemap(`${SITE}${pathname}`, { showArchives: true })
      ).toBe(false);
    }
  );

  it.each([
    "/",
    "/en/",
    "/posts/",
    "/posts/2/",
    "/posts/hoarder-app-replace-cubox/",
    "/en/posts/self-host-hoarder-replace-cubox/",
    "/tags/",
    "/tags/selfhost/",
    "/search/",
    "/about/",
    "/archives/",
    "/en/archives/",
  ])("keeps indexable page %s", pathname => {
    expect(
      shouldIncludeInSitemap(`${SITE}${pathname}`, { showArchives: true })
    ).toBe(true);
  });

  it.each(["/archives/", "/en/archives/"])(
    "drops %s when archives are disabled",
    pathname => {
      expect(
        shouldIncludeInSitemap(`${SITE}${pathname}`, { showArchives: false })
      ).toBe(false);
    }
  );

  it("does not treat posts whose slug contains archives as the archive page", () => {
    expect(
      shouldIncludeInSitemap(`${SITE}/posts/my-archives/`, {
        showArchives: false,
      })
    ).toBe(true);
  });
});
