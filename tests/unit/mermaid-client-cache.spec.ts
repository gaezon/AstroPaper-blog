import { describe, expect, it } from "vitest";
import {
  hashString,
  MermaidClientCache,
  stampCachedSvg,
} from "../../src/utils/mermaid-client-cache";

function createMockStorage(options?: { failSet?: boolean }): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (options?.failSet) {
        throw new Error("QuotaExceededError");
      }
      store.set(key, value);
    },
  };
}

describe("mermaid-client-cache", () => {
  it("produces deterministic fast hashes", () => {
    expect(hashString("graph TD\nA-->B")).toBe(hashString("graph TD\nA-->B"));
    expect(hashString("graph TD\nA-->B")).not.toBe(
      hashString("graph TD\nA-->C")
    );
  });

  it("rewrites cached SVG IDs cleanly with stampCachedSvg", () => {
    const svg =
      '<svg id="mermaid-dev-1"><style>#mermaid-dev-1 .node{fill:red;}</style><g id="mermaid-dev-1-g"></g></svg>';
    const stamped = stampCachedSvg(
      { id: "mermaid-dev-1", svg },
      "mermaid-dev-9"
    );

    expect(stamped).toContain('id="mermaid-dev-9"');
    expect(stamped).toContain("#mermaid-dev-9 .node");
    expect(stamped).toContain('id="mermaid-dev-9-g"');
    expect(stamped).not.toContain("mermaid-dev-1");
  });

  it("round-trips entries through memory and Storage tiers", () => {
    const storage = createMockStorage();
    const cacheA = new MermaidClientCache({ storage });

    cacheA.set("light", "graph TD\nA-->B", {
      id: "mermaid-dev-0",
      svg: '<svg id="mermaid-dev-0">light</svg>',
    });
    cacheA.set("dark", "graph TD\nA-->B", {
      id: "mermaid-dev-1",
      svg: '<svg id="mermaid-dev-1">dark</svg>',
    });

    // New instance simulates page reload reading from localStorage
    const cacheB = new MermaidClientCache({ storage });
    expect(cacheB.get("light", "graph TD\nA-->B")).toEqual({
      id: "mermaid-dev-0",
      svg: '<svg id="mermaid-dev-0">light</svg>',
    });
    expect(cacheB.get("dark", "graph TD\nA-->B")).toEqual({
      id: "mermaid-dev-1",
      svg: '<svg id="mermaid-dev-1">dark</svg>',
    });
  });

  it("evicts oldest entries when maxEntries or maxTotalChars is exceeded", () => {
    const storage = createMockStorage();
    const cache = new MermaidClientCache({
      storage,
      maxEntries: 2,
      maxTotalChars: 200,
    });

    cache.set("light", "diag-1", { id: "id-1", svg: "<svg>1</svg>" });
    cache.set("light", "diag-2", { id: "id-2", svg: "<svg>2</svg>" });
    cache.set("light", "diag-3", { id: "id-3", svg: "<svg>3</svg>" });

    const reloaded = new MermaidClientCache({
      storage,
      maxEntries: 2,
      maxTotalChars: 200,
    });
    expect(reloaded.get("light", "diag-1")).toBeNull();
    expect(reloaded.get("light", "diag-2")?.id).toBe("id-2");
    expect(reloaded.get("light", "diag-3")?.id).toBe("id-3");
  });

  it("survives Storage errors without throwing", () => {
    const failingStorage = createMockStorage({ failSet: true });
    const cache = new MermaidClientCache({ storage: failingStorage });

    expect(() =>
      cache.set("light", "graph TD\nA-->B", {
        id: "mermaid-dev-0",
        svg: "<svg></svg>",
      })
    ).not.toThrow();

    // Still available from in-memory tier
    expect(cache.get("light", "graph TD\nA-->B")).toEqual({
      id: "mermaid-dev-0",
      svg: "<svg></svg>",
    });
  });
});
