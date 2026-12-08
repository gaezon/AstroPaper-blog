import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  computeMermaidCacheKey,
  getMermaidPackageVersion,
  MERMAID_CACHE_VERSION,
  readMermaidCache,
  svgToDataUri,
  validateAndGetMermaidCacheDir,
  writeMermaidCache,
  type CachedMermaidEntry,
} from "../../src/utils/mermaid-cache";

const tempDirs: string[] = [];

async function makeTempCacheDir(): Promise<string> {
  const parent = await fs.mkdtemp(
    path.join(os.tmpdir(), "mermaid-cache-test-")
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

describe("mermaid-cache", () => {
  it("validates cache directory paths strictly", () => {
    const validProjectTmp = path.resolve(process.cwd(), "tmp", "mermaid-cache");
    expect(validateAndGetMermaidCacheDir(validProjectTmp)).toBe(
      validProjectTmp
    );

    const validSystemTmp = path.join(os.tmpdir(), "suite", "mermaid-cache");
    expect(validateAndGetMermaidCacheDir(validSystemTmp)).toBe(validSystemTmp);

    expect(() => validateAndGetMermaidCacheDir("/")).toThrow();
    expect(() => validateAndGetMermaidCacheDir(process.cwd())).toThrow();
    expect(() =>
      validateAndGetMermaidCacheDir(path.join(os.tmpdir(), "other-dir"))
    ).toThrow();
    expect(() =>
      validateAndGetMermaidCacheDir("/var/tmp/unsafe/mermaid-cache")
    ).toThrow();
  });

  it("reads installed mermaid package version", async () => {
    const version = await getMermaidPackageVersion();
    expect(version).not.toBe("unknown");
    expect(version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("changes cache key when diagram, theme configs, or version change", () => {
    const base = {
      diagram: "graph TD\nA --> B",
      lightConfig: { theme: "base", themeVariables: { primaryColor: "#fff" } },
      darkConfig: { theme: "base", themeVariables: { primaryColor: "#000" } },
      mermaidVersion: "12.3.0",
    };

    const k1 = computeMermaidCacheKey(base);
    const k2 = computeMermaidCacheKey({
      ...base,
      diagram: "graph TD\nA --> C",
    });
    const k3 = computeMermaidCacheKey({
      ...base,
      darkConfig: { theme: "base", themeVariables: { primaryColor: "#111" } },
    });
    const k4 = computeMermaidCacheKey({
      ...base,
      mermaidVersion: "12.4.0",
    });

    expect(new Set([k1, k2, k3, k4]).size).toBe(4);
    expect(k1).toMatch(/^[a-f0-9]{64}$/);
  });

  it("writes and reads valid entries and rejects corrupt or mismatched versions", async () => {
    const cacheDir = await makeTempCacheDir();
    const key = "abc123";
    const entry: CachedMermaidEntry = {
      version: MERMAID_CACHE_VERSION,
      light: {
        svg: '<svg id="mermaid-svg" viewBox="0 0 100 50"></svg>',
        width: 100,
        height: 50,
        description: "Light desc",
      },
      dark: {
        svg: '<svg id="mermaid-dark-svg" viewBox="0 0 100 50"></svg>',
        width: 100,
        height: 50,
        description: "Dark desc",
      },
    };

    expect(await readMermaidCache(cacheDir, key)).toBeNull();

    await writeMermaidCache(cacheDir, key, entry);
    expect(await readMermaidCache(cacheDir, key)).toEqual(entry);

    // Corrupt JSON returns null
    await fs.writeFile(path.join(cacheDir, `${key}.json`), "{broken", "utf-8");
    expect(await readMermaidCache(cacheDir, key)).toBeNull();

    // Version mismatch returns null
    await fs.writeFile(
      path.join(cacheDir, `${key}.json`),
      JSON.stringify({ ...entry, version: MERMAID_CACHE_VERSION + 99 }),
      "utf-8"
    );
    expect(await readMermaidCache(cacheDir, key)).toBeNull();
  });

  it("encodes SVG data URIs safely for src and srcset", () => {
    const svg =
      '\ufeff<svg id="mermaid-svg" style="font-family: Inter, sans-serif;">\n  <rect width="10" height="20"/>\n</svg>';

    const srcUri = svgToDataUri(svg, false);
    expect(srcUri.startsWith("data:image/svg+xml,")).toBe(true);
    expect(srcUri).toContain("%22");
    expect(srcUri).toContain("%2c");
    expect(srcUri).not.toContain("\n");
    expect(srcUri).toContain(" ");

    const srcsetUri = svgToDataUri(svg, true);
    expect(srcsetUri.startsWith("data:image/svg+xml,")).toBe(true);
    expect(srcsetUri).not.toContain(" ");
    expect(srcsetUri).toContain("%20");
    expect(srcsetUri).toContain("%2c");
  });
});
