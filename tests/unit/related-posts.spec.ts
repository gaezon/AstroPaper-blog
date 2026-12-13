import { describe, expect, it } from "vitest";
import { getRelatedPosts } from "../../src/utils/getRelatedPosts";

type MockPost = Parameters<typeof getRelatedPosts>[0];

function makePost(
  id: string,
  tags: string[],
  pubDatetime: string,
  modDatetime?: string
): MockPost {
  return {
    id,
    collection: "blog",
    data: {
      author: "Gaazeon",
      pubDatetime: new Date(pubDatetime),
      modDatetime: modDatetime ? new Date(modDatetime) : null,
      title: id,
      tags,
      description: `Description for ${id}`,
      locale: "zh-CN",
    },
  } as unknown as MockPost;
}

describe("getRelatedPosts", () => {
  const current = makePost(
    "current",
    ["自托管", "隐私"],
    "2024-06-01T00:00:00Z"
  );
  const twoMatches = makePost(
    "two-matches",
    ["自托管", "隐私", "效率工具"],
    "2024-01-01T00:00:00Z"
  );
  const oneMatchOlder = makePost(
    "one-match-older",
    ["自托管"],
    "2024-02-01T00:00:00Z"
  );
  const oneMatchNewer = makePost(
    "one-match-newer",
    ["隐私"],
    "2024-03-01T00:00:00Z",
    "2025-01-01T00:00:00Z"
  );
  const zeroMatches = makePost(
    "zero-matches",
    ["投资"],
    "2026-01-01T00:00:00Z"
  );

  it("ranks shared tags higher than recency and excludes the current post", () => {
    const related = getRelatedPosts(
      current,
      [current, zeroMatches, oneMatchOlder, twoMatches, oneMatchNewer],
      3
    );

    expect(related.map(p => p.id)).toEqual([
      "two-matches",
      "one-match-newer",
      "one-match-older",
    ]);
  });

  it("defaults to two and never fills spare slots with unrelated posts", () => {
    expect(
      getRelatedPosts(current, [twoMatches, oneMatchOlder, oneMatchNewer])
    ).toEqual([twoMatches, oneMatchNewer]);
    expect(
      getRelatedPosts(current, [current, oneMatchOlder, zeroMatches])
    ).toEqual([oneMatchOlder]);
  });

  it("ignores placeholder 'others' tags when scoring", () => {
    const base = makePost("base", ["others"], "2024-01-01T00:00:00Z");
    const otherPlaceholder = makePost(
      "other-placeholder",
      ["others"],
      "2024-02-01T00:00:00Z"
    );
    const newerDifferent = makePost(
      "newer-different",
      ["AI"],
      "2025-02-01T00:00:00Z"
    );

    const related = getRelatedPosts(
      base,
      [base, otherPlaceholder, newerDifferent],
      2
    );
    expect(related).toEqual([]);
  });
});
