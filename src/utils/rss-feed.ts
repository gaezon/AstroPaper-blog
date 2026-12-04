import rss from "@astrojs/rss";
import type { CollectionEntry } from "astro:content";
import { getPath } from "@/utils/getPath";
import postFilter from "@/utils/postFilter";
import { SITE } from "@/config";
import type { BlogLocale } from "@/utils/blog-locale";
import { getLocalizedPath, getLocalizedRssPath } from "@/utils/i18n-pages";

interface RssFeedOptions {
  title: string;
  description: string;
  locale: BlogLocale;
  posts: CollectionEntry<"blog" | "blog-en">[];
}

const FEED_ITEM_LIMIT = 10;
// Schema default for posts without tags; not a meaningful category.
const PLACEHOLDER_TAG = "others";

export async function generateRssFeed(options: RssFeedOptions) {
  const { title, description, locale, posts } = options;
  const homeUrl = new URL(getLocalizedPath(locale), SITE.website).href;
  const feedUrl = new URL(getLocalizedRssPath(locale), SITE.website).href;

  // Readers order and announce items by pubDate, so select and date items by
  // first publication. Editing a post (modDatetime) must not re-announce it.
  const latestPosts = posts
    .filter(postFilter)
    .sort(
      (a, b) =>
        new Date(b.data.pubDatetime).getTime() -
        new Date(a.data.pubDatetime).getTime()
    )
    .slice(0, FEED_ITEM_LIMIT);

  return rss({
    title,
    description,
    site: homeUrl,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: [
      `<language>${locale}</language>`,
      `<atom:link href="${feedUrl}" rel="self" type="application/rss+xml"/>`,
    ].join(""),
    items: latestPosts.map(({ data, id, filePath }) => ({
      link: getPath(id, filePath, true, data.slug),
      title: data.title,
      description: data.description,
      pubDate: new Date(data.pubDatetime),
      categories: data.tags.filter(tag => tag !== PLACEHOLDER_TAG),
    })),
  });
}

export function getRssTitle(locale: string): string {
  return locale === "en"
    ? `${SITE.titleEn || SITE.title} (English)`
    : SITE.title;
}

export function getRssDescription(locale: string): string {
  return locale === "en" ? SITE.descEn || SITE.desc : SITE.desc;
}
