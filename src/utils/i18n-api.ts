import type { CollectionEntry } from "astro:content";
import { generateOgImageForSite } from "@/utils/generateOgImages";
import { createOgResponse } from "@/utils/og-response";
import { SITE } from "@/config";
import {
  generateRssFeed,
  getRssDescription,
  getRssTitle,
} from "@/utils/rss-feed";
import { getPath } from "@/utils/getPath";
import type { BlogLocale } from "@/utils/blog-locale";
import { getBlogPosts } from "@/utils/i18n-pages";
import getSortedPosts from "@/utils/getSortedPosts";
import { unifiedCommentPaths } from "@/utils/generated/bilingualMapping";
import {
  buildBilingualPostMap,
  resolveBilingualCounterpartUrl,
} from "@/utils/i18n-seo";
import {
  buildIndexMd,
  buildLlmsFullTxt,
  buildLlmsTxt,
  extractMarkdownHeadings,
  type LlmsPostItem,
} from "@/utils/llms-content";

type BlogEntry = CollectionEntry<"blog" | "blog-en">;

export async function createLocalizedRssResponse(locale: BlogLocale) {
  const posts = await getBlogPosts(locale);
  return generateRssFeed({
    title: getRssTitle(locale),
    description: getRssDescription(locale),
    locale,
    posts,
  });
}

export async function createLocalizedSiteOgResponse(locale: BlogLocale) {
  const image = await generateOgImageForSite(locale);
  return createOgResponse(image);
}

export async function getLocalizedPostOgStaticPaths(locale: BlogLocale) {
  if (!SITE.dynamicOgImage) {
    return [];
  }

  const posts = await getBlogPosts(locale);

  return posts
    .filter(({ data }) => !data.ogImage)
    .map(post => ({
      params: {
        slug: getPath(post.id, post.filePath, false, post.data.slug),
        image: "index.png",
      },
      props: post,
    }));
}

export async function createLocalizedPostOgResponse(
  locale: BlogLocale,
  params: Record<string, string | string[] | undefined>,
  props: unknown,
  generateOgImageForPost: (post: BlogEntry) => Promise<Uint8Array | ArrayBuffer>
) {
  const requestedSlug = Array.isArray(params?.slug)
    ? params.slug.join("/")
    : (params?.slug ?? "");

  if (!SITE.dynamicOgImage) {
    return new Response(null, {
      status: 404,
      statusText: "Not found",
    });
  }

  try {
    const entry = props as BlogEntry | undefined;

    if (!entry) {
      return new Response(null, { status: 404, statusText: "Not found" });
    }

    const png = await generateOgImageForPost(entry);
    return createOgResponse(png);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.stderr.write(
      `[OG image route error] locale=${locale} slug=${requestedSlug || "(unknown)"}\n${errorMessage}\n`
    );

    return new Response(null, {
      status: 500,
      statusText: "OG generation error",
    });
  }
}

async function loadLlmsPostItems(
  locale: BlogLocale,
  siteBase: string,
  bilingualPostMap: ReturnType<typeof buildBilingualPostMap>
): Promise<LlmsPostItem[]> {
  const posts = getSortedPosts(await getBlogPosts(locale));
  return posts.map(post => {
    const pathname = getPath(post.id, post.filePath, true, post.data.slug);
    const url = new URL(pathname, siteBase).href;
    const counterpartUrl = resolveBilingualCounterpartUrl(
      url,
      bilingualPostMap,
      SITE.website
    );

    return {
      locale,
      title: post.data.title,
      url,
      description: post.data.description,
      pubDatetime: new Date(post.data.pubDatetime),
      modDatetime: post.data.modDatetime
        ? new Date(post.data.modDatetime)
        : null,
      tags: post.data.tags,
      headings: extractMarkdownHeadings(post.body),
      counterpartUrl,
    };
  });
}

export async function createLlmsDiscoveryResponse(
  variant: "llms" | "llms-full" | "index-md"
): Promise<Response> {
  const siteBase = SITE.website;
  const bilingualPostMap = buildBilingualPostMap(
    Object.values(unifiedCommentPaths)
  );
  const [zhPosts, enPosts] = await Promise.all([
    loadLlmsPostItems("zh-CN", siteBase, bilingualPostMap),
    loadLlmsPostItems("en", siteBase, bilingualPostMap),
  ]);

  const input = { siteUrl: siteBase, zhPosts, enPosts };

  if (variant === "index-md") {
    return new Response(buildIndexMd(input), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  const body =
    variant === "llms-full" ? buildLlmsFullTxt(input) : buildLlmsTxt(input);
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
