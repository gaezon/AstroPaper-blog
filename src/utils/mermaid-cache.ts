import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

export const MERMAID_CACHE_VERSION = 1;

export const DEFAULT_MERMAID_CACHE_DIR = path.resolve(
  process.cwd(),
  "tmp",
  "mermaid-cache"
);

export interface CachedMermaidVariant {
  svg: string;
  width: number;
  height: number;
  description?: string;
  title?: string;
}

export interface CachedMermaidEntry {
  version: number;
  light: CachedMermaidVariant;
  dark: CachedMermaidVariant;
}

let memoizedMermaidVersionPromise: Promise<string> | null = null;

/**
 * Validates and returns a safe absolute disk cache directory path for Mermaid SVGs.
 *
 * Safeguards:
 * 1. Final directory segment must strictly be `mermaid-cache`.
 * 2. Cannot be `/` or `process.cwd()`.
 * 3. Must reside within the project `tmp` directory or system `os.tmpdir()`.
 */
export function validateAndGetMermaidCacheDir(rawDir: string): string {
  const normalizedDir = path.resolve(rawDir);
  const allowedParents = [
    path.resolve(process.cwd(), "tmp"),
    path.resolve(os.tmpdir()),
  ];

  const isWithinAllowedParent = allowedParents.some(parent => {
    const relative = path.relative(parent, normalizedDir);
    return !relative.startsWith("..") && !path.isAbsolute(relative);
  });

  const isUnsafe =
    normalizedDir === path.resolve("/") ||
    normalizedDir === path.resolve(process.cwd()) ||
    path.basename(normalizedDir) !== "mermaid-cache" ||
    !isWithinAllowedParent;

  if (isUnsafe) {
    throw new Error(
      `Unsafe Mermaid cache directory: ${normalizedDir}. The target directory name must be strictly 'mermaid-cache' and must be located under the project 'tmp' or system 'tmp' directory.`
    );
  }

  return normalizedDir;
}

/**
 * Resolves the Mermaid disk cache directory from `MERMAID_CACHE_DIR`,
 * falling back to `DEFAULT_MERMAID_CACHE_DIR` if unset or invalid.
 */
export function getMermaidCacheDir(): string {
  const rawDir = process.env.MERMAID_CACHE_DIR;
  if (!rawDir) {
    return DEFAULT_MERMAID_CACHE_DIR;
  }

  try {
    return validateAndGetMermaidCacheDir(rawDir);
  } catch {
    return DEFAULT_MERMAID_CACHE_DIR;
  }
}

/**
 * Returns the installed `mermaid` package version (memoized), or `"unknown"` on failure.
 */
export function getMermaidPackageVersion(): Promise<string> {
  if (memoizedMermaidVersionPromise) {
    return memoizedMermaidVersionPromise;
  }

  memoizedMermaidVersionPromise = (async () => {
    try {
      const require = createRequire(import.meta.url);
      const pkg = require("mermaid/package.json") as { version?: unknown };
      return typeof pkg?.version === "string" && pkg.version.length > 0
        ? pkg.version
        : "unknown";
    } catch {
      return "unknown";
    }
  })();

  return memoizedMermaidVersionPromise;
}

/**
 * Computes a deterministic SHA-256 cache key covering cache version, Mermaid version,
 * diagram source, and both light and dark Mermaid configs.
 */
export function computeMermaidCacheKey(params: {
  diagram: string;
  lightConfig: unknown;
  darkConfig: unknown;
  mermaidVersion: string;
}): string {
  const payload = JSON.stringify({
    v: MERMAID_CACHE_VERSION,
    mermaidVersion: params.mermaidVersion,
    diagram: params.diagram,
    lightConfig: params.lightConfig,
    darkConfig: params.darkConfig,
  });

  return createHash("sha256").update(payload).digest("hex");
}

function isValidVariant(value: unknown): value is CachedMermaidVariant {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.svg !== "string" || candidate.svg.length === 0) {
    return false;
  }
  if (
    typeof candidate.width !== "number" ||
    !Number.isFinite(candidate.width) ||
    candidate.width <= 0
  ) {
    return false;
  }
  if (
    typeof candidate.height !== "number" ||
    !Number.isFinite(candidate.height) ||
    candidate.height <= 0
  ) {
    return false;
  }
  if (
    candidate.description !== undefined &&
    typeof candidate.description !== "string"
  ) {
    return false;
  }
  if (candidate.title !== undefined && typeof candidate.title !== "string") {
    return false;
  }
  return true;
}

function isValidCacheEntry(value: unknown): value is CachedMermaidEntry {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === MERMAID_CACHE_VERSION &&
    isValidVariant(candidate.light) &&
    isValidVariant(candidate.dark)
  );
}

/**
 * Reads and validates a cached Mermaid entry from `<cacheDir>/<key>.json`.
 * Returns `null` on cache miss, invalid JSON, or version mismatch.
 */
export async function readMermaidCache(
  cacheDir: string,
  key: string
): Promise<CachedMermaidEntry | null> {
  try {
    const raw = await fs.readFile(path.join(cacheDir, `${key}.json`), "utf-8");
    const parsed: unknown = JSON.parse(raw);
    return isValidCacheEntry(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Atomically writes a Mermaid cache entry to `<cacheDir>/<key>.json`.
 * Errors are ignored so read-only filesystems cannot fail builds.
 */
export async function writeMermaidCache(
  cacheDir: string,
  key: string,
  entry: CachedMermaidEntry
): Promise<void> {
  const targetPath = path.join(cacheDir, `${key}.json`);
  const tempPath = path.join(
    cacheDir,
    `${key}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
  );

  try {
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(tempPath, JSON.stringify(entry), "utf-8");
    await fs.rename(tempPath, targetPath);
  } catch {
    try {
      await fs.rm(tempPath, { force: true });
    } catch {
      // ignore cleanup failure
    }
  }
}

/**
 * Encodes an SVG string into a compact `data:image/svg+xml` URI.
 * Keeps `=`, `:`, `/` (and spaces when `!forSrcset`) unescaped; lowercases
 * remaining `%XX` hex escapes while leaving `"` (`%22`) and `,` (`%2c`) encoded.
 */
export function svgToDataUri(svg: string, forSrcset = false): string {
  const normalized = (svg.charCodeAt(0) === 0xfeff ? svg.slice(1) : svg)
    .trim()
    .replace(/\s+/g, " ");

  const encoded = encodeURIComponent(normalized).replace(
    /%[\dA-F]{2}/g,
    match => {
      switch (match) {
        case "%20":
          return forSrcset ? "%20" : " ";
        case "%3D":
          return "=";
        case "%3A":
          return ":";
        case "%2F":
          return "/";
        default:
          return match.toLowerCase();
      }
    }
  );

  return `data:image/svg+xml,${encoded}`;
}
