import type { CollectionEntry } from "astro:content";
import { slugifyStr } from "./slugify";
import postFilter from "./postFilter";

interface Tag {
  tag: string;
  tagName: string;
  count: number;
}

const getUniqueTags = (posts: CollectionEntry<"blog" | "blog-en">[]) => {
  const tags = new Map<string, Tag>();
  for (const post of posts.filter(postFilter)) {
    const seen = new Set<string>();
    for (const tagName of post.data.tags) {
      const tag = slugifyStr(tagName);
      if (seen.has(tag)) continue;
      seen.add(tag);
      const existing = tags.get(tag);
      if (existing) existing.count++;
      else tags.set(tag, { tag, tagName, count: 1 });
    }
  }
  return [...tags.values()].sort((a, b) => a.tag.localeCompare(b.tag));
};

export default getUniqueTags;
