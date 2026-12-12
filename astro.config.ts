// Compatibility between unified and vite types: avoid disabling validation, use local ignores
import { defineConfig, envField } from "astro/config";
import { headingFonts } from "./scripts/heading-fonts";
import { unified, type RehypePlugins } from "@astrojs/markdown-remark";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { transformerFileName } from "./src/utils/transformers/fileName";
import { SITE } from "./src/config";
import vercel from "@astrojs/vercel";
import rehypeMermaidFast from "./src/utils/rehype-mermaid-fast";
import rehypeCallouts from "rehype-callouts";
import rehypeTables from "./src/utils/rehype-tables";
import rehypeImageSize from "./src/utils/rehype-image-size";
import { shouldIncludeInSitemap } from "./src/utils/sitemap-filter";
import { LEGACY_TAG_REDIRECTS } from "./src/config/tag-redirects";
import { LEGACY_PAGE_REDIRECTS } from "./src/config/page-redirects";
import { serveArticleViewsInDev } from "./src/utils/article-views-dev-server";
import { serveTwikooRawInDev } from "./src/utils/twikoo-dev-server";
import { createMermaidConfig } from "./src/utils/mermaidTheme";
import { unifiedCommentPaths } from "./src/utils/generated/bilingualMapping";
import { buildBilingualPostMap } from "./src/utils/i18n-seo";
import {
  buildSitemapMetadata,
  resolvePaginationAlternateLocales,
} from "./src/utils/sitemap-metadata";

const bilingualPostMap = buildBilingualPostMap(
  Object.values(unifiedCommentPaths)
);
const sitemapMetadata = buildSitemapMetadata({
  blogDir: "src/data/blog",
  postPerPage: SITE.postPerPage,
});

// https://astro.build/config
// Enable build-time Mermaid rendering only in GitHub Actions where a browser is available.
// In other environments (e.g., local dev, Vercel), the plugin is skipped and raw mermaid
// code blocks remain; Layout.astro injects a client-side fallback renderer
// (src/scripts/mermaid-dev-preview.ts) instead so local preview matches production visuals.
const shouldRenderMermaidAtBuildTime = !!process.env.GITHUB_ACTIONS;
const mermaidLaunchOptions = process.env.MERMAID_CHROMIUM_EXECUTABLE_PATH
  ? ({
      executablePath: process.env.MERMAID_CHROMIUM_EXECUTABLE_PATH,
    } as const)
  : undefined;

const mermaidConfig: RehypePlugins = shouldRenderMermaidAtBuildTime
  ? [
      [
        rehypeMermaidFast,
        {
          lightConfig: createMermaidConfig("light"),
          darkConfig: createMermaidConfig("dark"),
          launchOptions: mermaidLaunchOptions,
        },
      ],
    ]
  : [];

export default defineConfig({
  site: SITE.website,
  adapter: vercel(),
  compressHTML: true,
  integrations: [
    headingFonts(),
    mdx(),
    sitemap({
      filter: page =>
        shouldIncludeInSitemap(page, { showArchives: SITE.showArchives }),
      i18n: {
        defaultLocale: "zh-CN",
        locales: {
          "zh-CN": "zh-CN",
          en: "en",
        },
      },
      serialize(item) {
        try {
          const urlObj = new URL(item.url);
          // Normalize pathname: remove leading/trailing slashes for processing
          // Note: "/" becomes "" and "/en/" becomes "/en"
          const path = urlObj.pathname.replace(/\/$/, "");
          const lastmod = sitemapMetadata.lastmodByPath.get(path);
          const withLastmod = (entry: typeof item) =>
            lastmod ? { ...entry, lastmod } : entry;

          // 1. Try exact match in bilingual map (for posts)
          const mapping = bilingualPostMap.get(path);
          const siteBase = SITE.website.replace(/\/$/, "");

          if (mapping) {
            return withLastmod({
              ...item,
              links: [
                { lang: "zh-CN", url: siteBase + mapping.zh },
                { lang: "en", url: siteBase + mapping.en },
                { lang: "x-default", url: siteBase + mapping.zh },
              ],
            });
          }

          // 2. Identify if it's a Single Post that failed exact match
          // Pagination/List pages: /posts, /posts/2, /en/posts, /en/posts/2
          const isPagination = /^(\/en)?\/posts(\/\d+)?$/.test(path);
          // Any post-like path: starts with /posts or /en/posts
          const isPostPath =
            path.startsWith("/posts/") || path.startsWith("/en/posts/");

          // If it looks like a post path, but isn't a pagination page, and wasn't found in map
          // -> It's a single language post. Do NOT generate alternates.
          if (isPostPath && !isPagination) {
            return withLastmod({ ...item, links: [] });
          }

          // 3. Filter Tag Detail pages
          // Tag details (e.g. /tags/foo) are usually language-specific and inconsistent
          const isTagDetail = /^(\/en)?\/tags\/[^/]+(\/\d+)?$/.test(path);
          if (isTagDetail) {
            return withLastmod({ ...item, links: [] });
          }

          // 3b. Guard numbered pagination pages against linking to non-existent counterpart pages
          const paginationLocales = resolvePaginationAlternateLocales(
            path,
            sitemapMetadata.maxPostPageByLocale
          );
          if (paginationLocales !== null && paginationLocales.length === 0) {
            return withLastmod({ ...item, links: [] });
          }

          // 4. Fallback: Structural pages (Home, Tags List, About, Pagination, etc.)

          // Check for English prefix
          const isEnglish = path === "/en" || path.startsWith("/en/");

          // Get the base path without language prefix
          const basePath = isEnglish ? path.replace(/^\/en/, "") : path;

          // Construct final URLs ensuring clean slashes
          // For Chinese (default) and x-default
          const zhUrl = siteBase + (basePath === "" ? "/" : `${basePath}/`);
          // For English
          const enUrl =
            siteBase + `/en${basePath === "" ? "/" : `${basePath}/`}`;

          return withLastmod({
            ...item,
            links: [
              {
                lang: "zh-CN",
                url: zhUrl,
              },
              {
                lang: "en",
                url: enUrl,
              },
              {
                lang: "x-default",
                url: zhUrl,
              },
            ],
          });
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error("Error serializing sitemap item:", item.url, error);
          return item;
        }
      },
    }),
  ],
  output: "static",
  trailingSlash: "always",
  redirects: { ...LEGACY_TAG_REDIRECTS, ...LEGACY_PAGE_REDIRECTS },
  // ClientRouter enables prefetch implicitly; make it explicit and prefetch
  // in-viewport links so list -> post navigation is near-instant on this static site.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "viewport",
  },
  i18n: {
    defaultLocale: "zh-CN",
    locales: ["zh-CN", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  markdown: {
    processor: unified({
      rehypePlugins: [
        // Build-time Mermaid rendering in GitHub Actions only; otherwise this plugin is skipped.
        ...mermaidConfig,
        rehypeCallouts,
        rehypeTables,
        // Normalize Markdown image priority and fallback rendering attributes
        rehypeImageSize,
      ],
    }),
    syntaxHighlight: {
      excludeLangs: ["mermaid"],
    },
    shikiConfig: {
      themes: { light: "min-light", dark: "night-owl" },
      defaultColor: false,
      wrap: false,
      transformers: [
        transformerFileName({ style: "v2", hideDot: false }),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
        transformerNotationDiff({ matchAlgorithm: "v3" }),
      ],
    },
  },
  vite: {
    plugins: [tailwindcss(), serveTwikooRawInDev(), serveArticleViewsInDev()],
    optimizeDeps: {
      entries: ["src/**/*.{astro,js,ts,jsx,tsx}"],
      exclude: ["@resvg/resvg-js"],
    },
  },
  image: {
    domains: ["img.gaazeon.com"],
    responsiveStyles: true,
    layout: "constrained",
    service: {
      entrypoint: "./src/utils/markdown-image-service.ts",
    },
  },
  env: {
    schema: {
      PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({
        access: "public",
        context: "client",
        optional: true,
      }),
      UMAMI_PROXY_SECRET: envField.string({
        access: "secret",
        context: "server",
        optional: true,
      }),
    },
  },
});
