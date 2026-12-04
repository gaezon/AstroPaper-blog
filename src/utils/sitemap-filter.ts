// Decides which built pages belong in sitemap-index.xml.
// Utility pages that render `noindex` must stay out, otherwise the sitemap
// and the page send search engines contradictory signals.

const NOINDEX_PATH_PATTERN = /^\/(?:en\/)?translation-not-found\/?$/;
const ARCHIVES_PATH_PATTERN = /^\/(?:en\/)?archives\/?$/;

interface SitemapFilterOptions {
  showArchives: boolean;
}

export function shouldIncludeInSitemap(
  page: string,
  { showArchives }: SitemapFilterOptions
): boolean {
  const pathname = new URL(page, "https://sitemap.invalid").pathname;

  if (NOINDEX_PATH_PATTERN.test(pathname)) return false;
  if (!showArchives && ARCHIVES_PATH_PATTERN.test(pathname)) return false;

  return true;
}
