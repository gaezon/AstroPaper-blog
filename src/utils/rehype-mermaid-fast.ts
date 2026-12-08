import type { Element, Parent, Root, RootContent } from "hast";
import { SKIP, visit } from "unist-util-visit";
import { renderMermaidBatch } from "./mermaid-browser-pool";
import {
  computeMermaidCacheKey,
  getMermaidCacheDir,
  getMermaidPackageVersion,
  readMermaidCache,
  svgToDataUri,
  writeMermaidCache,
  type CachedMermaidEntry,
} from "./mermaid-cache";

export interface RehypeMermaidFastOptions {
  lightConfig: Record<string, unknown>;
  darkConfig: Record<string, unknown>;
  launchOptions?: {
    executablePath?: string;
  };
  cacheDir?: string;
  renderer?: typeof renderMermaidBatch;
}

interface MatchedDiagram {
  parent: Parent;
  index: number;
  diagram: string;
}

interface MissingDiagramTask {
  key: string;
  scopedKey: string;
  diagram: string;
  resolve: (entry: CachedMermaidEntry) => void;
  reject: (reason: unknown) => void;
}

const memoryCache = new Map<string, CachedMermaidEntry>();
const inFlight = new Map<string, Promise<CachedMermaidEntry>>();

function getClassList(node: Element): string[] {
  const raw: unknown = node.properties?.className;
  if (Array.isArray(raw)) {
    return raw.map(item => String(item));
  }
  if (typeof raw === "string") {
    return raw.trim().split(/\s+/).filter(Boolean);
  }
  return [];
}

function hasClass(node: Element, target: string): boolean {
  return getClassList(node).includes(target);
}

function extractDiagramText(node: RootContent): string {
  if (node.type === "text") {
    return node.value;
  }
  if (node.type === "element") {
    if (node.tagName === "br") {
      return "\n";
    }
    return node.children.map(extractDiagramText).join("");
  }
  return "";
}

function findSingleMermaidCodeInPre(pre: Element): Element | null {
  let codeNode: Element | null = null;

  for (const child of pre.children) {
    if (child.type === "text") {
      if (/\S/.test(child.value)) {
        return null;
      }
      continue;
    }

    if (
      child.type === "element" &&
      child.tagName === "code" &&
      hasClass(child, "language-mermaid") &&
      !codeNode
    ) {
      codeNode = child;
      continue;
    }

    return null;
  }

  return codeNode;
}

function collectMermaidNodes(tree: Root): MatchedDiagram[] {
  const matches: MatchedDiagram[] = [];

  visit(tree, "element", (node, index, parent) => {
    if (index === undefined || !parent) return;

    if (node.tagName === "pre") {
      if (hasClass(node, "mermaid")) {
        matches.push({
          parent,
          index,
          diagram: extractDiagramText(node),
        });
        return SKIP;
      }

      const codeNode = findSingleMermaidCodeInPre(node);
      if (codeNode) {
        matches.push({
          parent,
          index,
          diagram: extractDiagramText(codeNode),
        });
        return SKIP;
      }

      return;
    }

    if (node.tagName === "code" && hasClass(node, "language-mermaid")) {
      matches.push({
        parent,
        index,
        diagram: extractDiagramText(node),
      });
      return SKIP;
    }
  });

  return matches;
}

function buildPictureElement(
  entry: CachedMermaidEntry,
  index: number
): Element {
  const imgProperties: Element["properties"] = {
    alt: entry.light.description ?? "",
    height: entry.light.height,
    id: `mermaid-${index}`,
    src: svgToDataUri(entry.light.svg, false),
    width: entry.light.width,
  };

  if (entry.light.title) {
    imgProperties.title = entry.light.title;
  }

  return {
    type: "element",
    tagName: "picture",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "source",
        properties: {
          height: entry.dark.height,
          id: `mermaid-dark-${index}`,
          media: "(prefers-color-scheme: dark)",
          srcset: svgToDataUri(entry.dark.svg, true),
          width: entry.dark.width,
        },
        children: [],
      },
      {
        type: "element",
        tagName: "img",
        properties: imgProperties,
        children: [],
      },
    ],
  };
}

/**
 * High-speed Rehype plugin for build-time Mermaid rendering.
 *
 * Uses a three-tier lookup (in-memory -> in-flight dedup -> SHA-256 disk cache)
 * and falls back to a persistent single-browser/single-page Playwright pool
 * only for diagrams not yet cached.
 */
export default function rehypeMermaidFast(options: RehypeMermaidFastOptions) {
  const renderer = options.renderer ?? renderMermaidBatch;

  return async (tree: Root): Promise<void> => {
    const matches = collectMermaidNodes(tree);
    if (matches.length === 0) return;

    const cacheDir = options.cacheDir ?? getMermaidCacheDir();
    const mermaidVersion = await getMermaidPackageVersion();

    const resolved = new Array<CachedMermaidEntry | null>(matches.length).fill(
      null
    );
    const diskChecks: Promise<void>[] = [];
    const flightWaiters: Promise<void>[] = [];
    const missingTasks: MissingDiagramTask[] = [];

    for (let i = 0; i < matches.length; i += 1) {
      const diagram = matches[i].diagram;
      const key = computeMermaidCacheKey({
        diagram,
        lightConfig: options.lightConfig,
        darkConfig: options.darkConfig,
        mermaidVersion,
      });
      const scopedKey = `${cacheDir}\0${key}`;

      const memHit = memoryCache.get(scopedKey);
      if (memHit) {
        resolved[i] = memHit;
        continue;
      }

      const activeFlight = inFlight.get(scopedKey);
      if (activeFlight) {
        flightWaiters.push(
          activeFlight.then(entry => {
            resolved[i] = entry;
          })
        );
        continue;
      }

      let deferredResolve!: (entry: CachedMermaidEntry) => void;
      let deferredReject!: (reason: unknown) => void;
      const flightPromise = new Promise<CachedMermaidEntry>((res, rej) => {
        deferredResolve = res;
        deferredReject = rej;
      });
      // Prevent unhandled rejections if a render fails before other waiters attach.
      flightPromise.catch(() => {});
      inFlight.set(scopedKey, flightPromise);

      diskChecks.push(
        (async () => {
          const diskHit = await readMermaidCache(cacheDir, key);
          if (diskHit) {
            memoryCache.set(scopedKey, diskHit);
            inFlight.delete(scopedKey);
            deferredResolve(diskHit);
            resolved[i] = diskHit;
            return;
          }

          missingTasks.push({
            key,
            scopedKey,
            diagram,
            resolve: deferredResolve,
            reject: deferredReject,
          });
          flightWaiters.push(
            flightPromise.then(entry => {
              resolved[i] = entry;
            })
          );
        })()
      );
    }

    await Promise.all(diskChecks);

    if (missingTasks.length > 0) {
      try {
        const rendered = await renderer(
          missingTasks.map(task => task.diagram),
          {
            lightConfig: options.lightConfig,
            darkConfig: options.darkConfig,
            launchOptions: options.launchOptions,
          }
        );

        if (rendered.length !== missingTasks.length) {
          throw new Error("Renderer returned fewer entries than expected.");
        }

        const writes: Promise<void>[] = [];
        for (let idx = 0; idx < missingTasks.length; idx += 1) {
          const task = missingTasks[idx];
          const entry = rendered[idx];
          if (!entry) {
            throw new Error(`Missing rendered entry at index ${idx}.`);
          }
          memoryCache.set(task.scopedKey, entry);
          inFlight.delete(task.scopedKey);
          task.resolve(entry);
          writes.push(writeMermaidCache(cacheDir, task.key, entry));
        }

        await Promise.all(writes);
      } catch (error) {
        for (const task of missingTasks) {
          inFlight.delete(task.scopedKey);
          task.reject(error);
        }
        throw error;
      }
    }

    await Promise.all(flightWaiters);

    for (let i = 0; i < matches.length; i += 1) {
      const entry = resolved[i];
      if (!entry) {
        throw new Error(`Missing rendered Mermaid entry at index ${i}`);
      }
      const match = matches[i];
      match.parent.children[match.index] = buildPictureElement(entry, i);
    }
  };
}
