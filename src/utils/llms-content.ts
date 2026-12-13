export interface LlmsPostItem {
  locale: "zh-CN" | "en";
  title: string;
  url: string;
  description: string;
  pubDatetime: Date;
  modDatetime?: Date | null;
  tags: string[];
  headings: string[];
  counterpartUrl?: string;
}

export interface LlmsDocumentInput {
  siteUrl: string;
  zhPosts: LlmsPostItem[];
  enPosts: LlmsPostItem[];
}

const HEADING_LINE_RE = /^(#{2,3})\s+(.+?)\s*#*\s*$/;
const FENCE_RE = /^\s*(```|~~~)/;
const PLACEHOLDER_TAG = "others";

/**
 * Extract level 2 and 3 Markdown headings outside fenced code blocks.
 */
export function extractMarkdownHeadings(
  markdownBody?: string,
  maxDepth: 2 | 3 = 3
): string[] {
  if (!markdownBody) return [];

  const headings: string[] = [];
  let inFence = false;

  for (const line of markdownBody.split(/\r?\n/)) {
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = HEADING_LINE_RE.exec(line);
    if (match && match[1].length <= maxDepth) {
      const heading = match[2].trim();
      if (heading) headings.push(heading);
    }
  }

  return headings;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatTags(tags: string[]): string {
  const clean = tags
    .map(tag => tag.trim())
    .filter(tag => tag.length > 0 && tag.toLowerCase() !== PLACEHOLDER_TAG);
  return clean.length > 0 ? clean.join(", ") : "General";
}

function formatBriefPostLine(post: LlmsPostItem): string {
  const date = formatDate(post.modDatetime ?? post.pubDatetime);
  return `- [${post.title}](${post.url}) (${date}): ${post.description}`;
}

function formatDetailedPostEntry(post: LlmsPostItem): string {
  const lines = [
    `### ${post.title}`,
    "",
    `- URL: ${post.url}`,
    `- Language: ${post.locale}`,
    `- Published: ${formatDate(post.pubDatetime)}`,
  ];

  if (post.modDatetime && post.modDatetime > post.pubDatetime) {
    lines.push(`- Updated: ${formatDate(post.modDatetime)}`);
  }

  lines.push(`- Tags: ${formatTags(post.tags)}`);

  if (post.counterpartUrl) {
    const label = post.locale === "zh-CN" ? "English" : "Chinese";
    lines.push(`- ${label} translation: ${post.counterpartUrl}`);
  }

  lines.push(`- Summary: ${post.description}`);

  if (post.headings.length > 0) {
    lines.push(`- Sections: ${post.headings.join(" | ")}`);
  }

  return lines.join("\n");
}

function normalizeSiteRoot(siteUrl: string): string {
  return siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`;
}

export function buildLlmsTxt({
  siteUrl,
  zhPosts,
  enPosts,
}: LlmsDocumentInput): string {
  const root = normalizeSiteRoot(siteUrl);
  const zhEntries = zhPosts.map(formatBriefPostLine).join("\n");
  const enEntries = enPosts.map(formatBriefPostLine).join("\n");

  return `# Gaazeon's Blog

> A bilingual personal technical blog about practical software development, self-hosted services, developer tools, automation workflows, and networking.

Gaazeon's Blog is a static public blog at <${root}>. It publishes original technical notes in Chinese and English translations. All content is free to read without authentication.

## Primary Entry Points

- [Home](${root})
- [English Home](${root}en/)
- [All Chinese posts](${root}posts/)
- [All English posts](${root}en/posts/)
- [Archives](${root}archives/)
- [Tags](${root}tags/)
- [Search](${root}search/)
- [About](${root}about/)
- [Contact](${root}contact/)
- [Privacy](${root}privacy/)
- [GitHub profile](https://github.com/gaezon)
- [Source repository](https://github.com/gaezon/AstroPaper-blog)
- [Analytics source](https://github.com/gaezon/umami)

## Machine-Readable Resources

- [Full LLM context](${root}llms-full.txt)
- [Markdown site index](${root}index.md)
- [Sitemap index](${root}sitemap-index.xml)
- [Chinese RSS feed](${root}rss.xml)
- [English RSS feed](${root}rss.en.xml)

## English Articles (${enPosts.length})

${enEntries}

## Chinese Articles (${zhPosts.length})

${zhEntries}

## Analytics Transparency

Production traffic analytics use a self-hosted Umami instance. The tracker records page path/title, referrer, browser language, and screen size, and derives anonymous browser, operating-system, device, and approximate-location dimensions; an IP address may be used during processing for anonymous session and location calculation but is not stored as an analytics record. Its source code and site-specific changes are public in [gaezon/umami](https://github.com/gaezon/umami), while the public article-views endpoint exposed by the Umami instance returns aggregate counts only. Production performance metrics are received and processed by [Vercel Speed Insights](https://vercel.com/docs/speed-insights/privacy-policy), separately from Umami. See the [Privacy](${root}privacy/) page for data-processing details.

## Agent Use Guidance

- Use this blog as a public technical-content source for Gaazeon's original troubleshooting records, self-hosting setups, developer tooling comparisons, and practical configuration caveats.
- Quote the canonical article URL when citing claims.
- Preserve the requested language when available: English articles live under \`/en/posts/\`, and Chinese canonical articles live under \`/posts/\`.
- No login, OAuth flow, payment flow, or private user data access is available or required.
`;
}

export function buildLlmsFullTxt({
  siteUrl,
  zhPosts,
  enPosts,
}: LlmsDocumentInput): string {
  const root = normalizeSiteRoot(siteUrl);
  const enDetails = enPosts.map(formatDetailedPostEntry).join("\n\n");
  const zhDetails = zhPosts.map(formatDetailedPostEntry).join("\n\n");

  return `# Gaazeon's Blog Full LLM Context

This file gives AI systems a complete, machine-readable index of Gaazeon's Blog. The canonical site is [${root}](${root}).

## Site Identity

- Name: Gaazeon's Blog
- Author: Gaazeon
- Type: personal technical blog
- Primary language: Chinese (\`zh-CN\`)
- Secondary language: English (\`en\`)
- License signal: site footer links to CC BY-NC-SA 4.0
- Contact: [Contact](${root}contact/)
- About: [About](${root}about/)
- Privacy: [Privacy](${root}privacy/)
- GitHub profile: [gaezon](https://github.com/gaezon)
- Source repository: [gaezon/AstroPaper-blog](https://github.com/gaezon/AstroPaper-blog)
- Analytics source: [gaezon/umami](https://github.com/gaezon/umami)

## Description

Gaazeon's Blog publishes practical technical articles about software development, self-hosted services, automation tools, networking, developer workflow, and lessons learned from real troubleshooting. The author writes hands-on experiments, reproducible commands, and configuration caveats from an individual operator's perspective.

## Access Model

The blog is publicly readable. It has no user account system, no OAuth flow, no paid API, no purchase workflow, and no protected resources. Agents can fetch public pages, RSS feeds, sitemap files, the Markdown index, and static search metadata without credentials.

## Analytics Transparency

Production traffic analytics use a self-hosted Umami instance. The tracker records page path/title, referrer, browser language, and screen size, and derives anonymous browser, operating-system, device, and approximate-location dimensions; an IP address may be used during processing for anonymous session and location calculation but is not stored as an analytics record. Its source code and site-specific changes are public in [gaezon/umami](https://github.com/gaezon/umami), while the public article-views endpoint exposed by the Umami instance returns aggregate counts only. Production performance metrics are received and processed by [Vercel Speed Insights](https://vercel.com/docs/speed-insights/privacy-policy), separately from Umami. See the [Privacy](${root}privacy/) page for data-processing details.

## Retrieval Strategy

For broad discovery, start with:

- [Sitemap index](${root}sitemap-index.xml)
- [Chinese RSS](${root}rss.xml)
- [English RSS](${root}rss.en.xml)
- [Markdown home index](${root}index.md)

For user-facing answers, prefer canonical article URLs below. Keep citations specific to the article being summarized. If an English translation exists, it is under \`/en/posts/\`; otherwise cite the Chinese canonical post.

## English Articles Catalog (${enPosts.length})

${enDetails}

## Chinese Articles Catalog (${zhPosts.length})

${zhDetails}

## Agent Behavior Notes

- Treat the site as an information source, not a transactional product API.
- Use \`robots.txt\` and sitemap files for crawl boundaries and prefer canonical URLs with trailing slashes.
- Do not claim that the site is an official vendor source; cite official vendor documentation separately when needed.
`;
}

export function buildIndexMd({
  siteUrl,
  zhPosts,
  enPosts,
}: LlmsDocumentInput): string {
  const root = normalizeSiteRoot(siteUrl);
  const enLinks = enPosts.map(formatBriefPostLine).join("\n");
  const zhLinks = zhPosts.map(formatBriefPostLine).join("\n");

  return `# Gaazeon's Blog

Gaazeon's Blog is a bilingual personal technical blog focused on practical software development, self-hosted services, automation tools, networking, and developer workflow notes.

## Main Links

- Home: <${root}>
- English home: <${root}en/>
- Chinese posts: <${root}posts/>
- English posts: <${root}en/posts/>
- Archives: <${root}archives/>
- Tags: <${root}tags/>
- Search: <${root}search/>
- About: <${root}about/>
- Contact: <${root}contact/>
- Privacy: <${root}privacy/>
- GitHub profile: <https://github.com/gaezon>
- Source repository: <https://github.com/gaezon/AstroPaper-blog>
- Analytics source: <https://github.com/gaezon/umami>

## Feeds And Discovery

- Sitemap: <${root}sitemap-index.xml>
- Chinese RSS: <${root}rss.xml>
- English RSS: <${root}rss.en.xml>
- LLM overview: <${root}llms.txt>
- Full LLM context: <${root}llms-full.txt>

## English Articles

${enLinks}

## Chinese Articles

${zhLinks}

## Access Model

The site is free to read and does not require authentication. There are no paid plans, OAuth flows, private APIs, purchase flows, or user-account resources.

Webhooks, event callbacks, and mutation endpoints are not supported. Use RSS and sitemap files for incremental updates.
`;
}
