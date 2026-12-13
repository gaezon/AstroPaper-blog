import type { CollectionEntry } from "astro:content";
import { slugifyStr } from "./slugify";

type PostEntry = CollectionEntry<"blog" | "blog-en">;

const PLACEHOLDER_TAG = "others";

function normalizeTags(tags: string[] | undefined): Set<string> {
  return new Set(
    (tags ?? [])
      .map(tag => slugifyStr(tag.trim()))
      .filter(tag => tag.length > 0 && tag !== PLACEHOLDER_TAG)
  );
}

function getEffectiveTimestamp(post: PostEntry): number {
  const effective = post.data.modDatetime ?? post.data.pubDatetime;
  return new Date(effective).getTime();
}

/**
 * Select related posts in the same collection using shared tag overlap
 * with recency as tie-breaker.
 */
export function getRelatedPosts<T extends PostEntry>(
  currentPost: T,
  allPosts: readonly T[],
  limit = 2
): T[] {
  if (limit <= 0) return [];

  const currentTags = normalizeTags(currentPost.data.tags);

  return allPosts
    .filter(candidate => candidate.id !== currentPost.id)
    .map(candidate => {
      const candidateTags = normalizeTags(candidate.data.tags);
      let overlap = 0;
      for (const tag of candidateTags) {
        if (currentTags.has(tag)) overlap += 1;
      }
      return {
        post: candidate,
        score: overlap,
        timestamp: getEffectiveTimestamp(candidate),
      };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.timestamp - a.timestamp;
    })
    .slice(0, limit)
    .map(item => item.post);
}
