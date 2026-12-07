import { unifiedCommentPaths } from "@/utils/generated/bilingualMapping";

export type BilingualPathMapping = Record<
  string,
  { zhPath: string; enPath: string }
>;

/**
 * Create a resolver for canonical Umami paths from a bilingual mapping.
 * Bilingual posts always use the same Chinese-first order so both locales
 * share one CDN cache key.
 */
export function createArticleViewPathResolver(
  mapping: BilingualPathMapping
): (articlePath: string) => string[] {
  const articleViewPathMap = new Map<string, readonly string[]>();

  for (const { zhPath, enPath } of Object.values(mapping)) {
    const paths = [zhPath, enPath] as const;
    articleViewPathMap.set(zhPath, paths);
    articleViewPathMap.set(enPath, paths);
  }

  return (articlePath: string): string[] => [
    ...(articleViewPathMap.get(articlePath) ?? [articlePath]),
  ];
}

/**
 * Return the canonical Umami paths for an article. Bilingual posts always use
 * the same Chinese-first order so both locales share one CDN cache key.
 */
export const getArticleViewPaths =
  createArticleViewPathResolver(unifiedCommentPaths);
