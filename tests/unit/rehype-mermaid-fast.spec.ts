import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Element, Root } from "hast";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MERMAID_CACHE_VERSION,
  type CachedMermaidEntry,
} from "../../src/utils/mermaid-cache";
import rehypeMermaidFast from "../../src/utils/rehype-mermaid-fast";

const tempDirs: string[] = [];

async function makeTempCacheDir(): Promise<string> {
  const parent = await fs.mkdtemp(
    path.join(os.tmpdir(), "rehype-mermaid-fast-test-")
  );
  tempDirs.push(parent);
  return path.join(parent, "mermaid-cache");
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

function makeDiagramTree(diagrams: string[]): Root {
  return {
    type: "root",
    children: [
      ...diagrams.map((diagram): Element => ({
        type: "element",
        tagName: "pre",
        properties: {},
        children: [
          {
            type: "element",
            tagName: "code",
            properties: { className: ["language-mermaid"] },
            children: [{ type: "text", value: diagram }],
          },
        ],
      })),
      {
        type: "element",
        tagName: "pre",
        properties: {},
        children: [
          {
            type: "element",
            tagName: "code",
            properties: { className: ["language-ts"] },
            children: [{ type: "text", value: "const x = 1;" }],
          },
        ],
      },
    ],
  };
}

function makeFakeEntry(label: string): CachedMermaidEntry {
  return {
    version: MERMAID_CACHE_VERSION,
    light: {
      svg: `<svg id="mermaid-svg" viewBox="0 0 120 60"><title>${label}</title></svg>`,
      width: 120,
      height: 60,
      description: `desc:${label}`,
      title: `title:${label}`,
    },
    dark: {
      svg: `<svg id="mermaid-dark-svg" viewBox="0 0 120 60"><title>${label}-dark</title></svg>`,
      width: 120,
      height: 60,
      description: `desc:${label}`,
      title: `title:${label}`,
    },
  };
}

describe("rehype-mermaid-fast", () => {
  it("transforms mermaid code blocks into <picture> elements and preserves non-mermaid code", async () => {
    const cacheDir = await makeTempCacheDir();
    const renderer = vi.fn(async (diagrams: string[]) =>
      diagrams.map(d => makeFakeEntry(d))
    );

    const plugin = rehypeMermaidFast({
      lightConfig: { theme: "base" },
      darkConfig: { theme: "base" },
      cacheDir,
      renderer,
    });

    const tree = makeDiagramTree(["graph TD\nA-->B", "flowchart LR\nC-->D"]);
    await plugin(tree);

    expect(renderer).toHaveBeenCalledTimes(1);
    expect(renderer.mock.calls[0][0]).toEqual([
      "graph TD\nA-->B",
      "flowchart LR\nC-->D",
    ]);

    const pictures = tree.children.filter(
      (child): child is Element =>
        child.type === "element" && child.tagName === "picture"
    );
    expect(pictures).toHaveLength(2);

    const firstSource = pictures[0].children[0] as Element;
    const firstImg = pictures[0].children[1] as Element;
    expect(firstSource.tagName).toBe("source");
    expect(firstSource.properties?.id).toBe("mermaid-dark-0");
    expect(firstSource.properties?.media).toBe("(prefers-color-scheme: dark)");
    expect(String(firstSource.properties?.srcset)).toContain(
      "data:image/svg+xml,"
    );

    expect(firstImg.tagName).toBe("img");
    expect(firstImg.properties?.id).toBe("mermaid-0");
    expect(firstImg.properties?.alt).toBe("desc:graph TD\nA-->B");
    expect(firstImg.properties?.title).toBe("title:graph TD\nA-->B");
    expect(firstImg.properties?.width).toBe(120);
    expect(firstImg.properties?.height).toBe(60);

    const secondSource = pictures[1].children[0] as Element;
    const secondImg = pictures[1].children[1] as Element;
    expect(secondSource.properties?.id).toBe("mermaid-dark-1");
    expect(secondImg.properties?.id).toBe("mermaid-1");

    // Non-mermaid block remains untouched
    const last = tree.children[2] as Element;
    expect(last.tagName).toBe("pre");
  });

  it("deduplicates repeated diagrams and skips renderer on warm memory/disk cache", async () => {
    const cacheDir = await makeTempCacheDir();
    const renderer = vi.fn(async (diagrams: string[]) =>
      diagrams.map(d => makeFakeEntry(d))
    );

    const plugin = rehypeMermaidFast({
      lightConfig: { theme: "base" },
      darkConfig: { theme: "base" },
      cacheDir,
      renderer,
    });

    // Duplicate diagram on same tree triggers only 1 render
    const tree1 = makeDiagramTree(["graph TD\nX-->Y", "graph TD\nX-->Y"]);
    await plugin(tree1);
    expect(renderer).toHaveBeenCalledTimes(1);
    expect(renderer.mock.calls[0][0]).toEqual(["graph TD\nX-->Y"]);

    // Second run hits memory cache -> 0 renderer calls
    const tree2 = makeDiagramTree(["graph TD\nX-->Y"]);
    await plugin(tree2);
    expect(renderer).toHaveBeenCalledTimes(1);

    // Fresh cacheDir-backed instance without memory cache hits disk cache -> 0 calls
    const renderer2 = vi.fn(async (diagrams: string[]) =>
      diagrams.map(d => makeFakeEntry(d))
    );
    const plugin2 = rehypeMermaidFast({
      lightConfig: { theme: "base" },
      darkConfig: { theme: "base" },
      cacheDir,
      renderer: renderer2,
    });

    // Note: tree3 runs against same cacheDir; even if memoryCache wasn't warmed
    // by plugin2, disk cache satisfies it with zero renderer2 calls.
    const tree3 = makeDiagramTree(["graph TD\nX-->Y"]);
    await plugin2(tree3);
    expect(renderer2).not.toHaveBeenCalled();
  });

  it("does not invoke renderer when tree has no mermaid diagrams", async () => {
    const cacheDir = await makeTempCacheDir();
    const renderer = vi.fn();

    const plugin = rehypeMermaidFast({
      lightConfig: { theme: "base" },
      darkConfig: { theme: "base" },
      cacheDir,
      renderer,
    });

    const tree: Root = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          properties: {},
          children: [{ type: "text", value: "hello" }],
        },
      ],
    };

    await plugin(tree);
    expect(renderer).not.toHaveBeenCalled();
  });
});
