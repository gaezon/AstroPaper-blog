import { createMermaidConfig, type MermaidThemeMode } from "./mermaidTheme";

export type MermaidTheme = MermaidThemeMode;

export interface CachedClientSvg {
  id: string;
  svg: string;
}

interface StorageIndexEntry {
  key: string;
  len: number;
}

const STORAGE_PREFIX = "mermaid-svg-v1:";
const STORAGE_INDEX_KEY = `${STORAGE_PREFIX}index`;
const DEFAULT_MAX_ENTRIES = 32;
const DEFAULT_MAX_TOTAL_CHARS = 512_000;

const THEME_SIGNATURES: Record<MermaidTheme, string> = {
  light: JSON.stringify(createMermaidConfig("light")),
  dark: JSON.stringify(createMermaidConfig("dark")),
};

/**
 * Computes a fast synchronous 64-bit FNV-1a-derived hex digest using two
 * independent 32-bit hashes to keep collision risk negligible without async crypto.
 */
export function hashString(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i & 0xff) << 8);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/**
 * Rewrites a cached SVG's root/internal IDs to a fresh unique DOM ID.
 */
export function stampCachedSvg(
  entry: CachedClientSvg,
  freshId: string
): string {
  if (entry.id === freshId) {
    return entry.svg;
  }
  return entry.svg.replaceAll(entry.id, freshId);
}

function resolveDefaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Two-tier (in-memory LRU + bounded localStorage) cache for client-side Mermaid SVGs.
 */
export class MermaidClientCache {
  private readonly memory = new Map<string, CachedClientSvg>();
  private readonly storage: Storage | null;
  private readonly maxEntries: number;
  private readonly maxTotalChars: number;

  constructor(options?: {
    storage?: Storage | null;
    maxEntries?: number;
    maxTotalChars?: number;
  }) {
    this.storage =
      options && "storage" in options
        ? (options.storage ?? null)
        : resolveDefaultStorage();
    this.maxEntries = options?.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.maxTotalChars = options?.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;
  }

  buildKey(theme: MermaidTheme, source: string): string {
    return `${theme}:${hashString(`${THEME_SIGNATURES[theme]}\0${source}`)}`;
  }

  get(theme: MermaidTheme, source: string): CachedClientSvg | null {
    const key = this.buildKey(theme, source);

    const memHit = this.memory.get(key);
    if (memHit) {
      this.touchMemory(key, memHit);
      return { ...memHit };
    }

    if (!this.storage) {
      return null;
    }

    try {
      const raw = this.storage.getItem(`${STORAGE_PREFIX}${key}`);
      if (!raw) return null;

      const parsed: unknown = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        typeof (parsed as CachedClientSvg).id !== "string" ||
        typeof (parsed as CachedClientSvg).svg !== "string" ||
        (parsed as CachedClientSvg).id.length === 0 ||
        (parsed as CachedClientSvg).svg.length === 0
      ) {
        this.storage.removeItem(`${STORAGE_PREFIX}${key}`);
        return null;
      }

      const entry: CachedClientSvg = {
        id: (parsed as CachedClientSvg).id,
        svg: (parsed as CachedClientSvg).svg,
      };
      this.touchMemory(key, entry);
      return { ...entry };
    } catch {
      return null;
    }
  }

  set(theme: MermaidTheme, source: string, entry: CachedClientSvg): void {
    if (!entry.id || !entry.svg) return;

    const key = this.buildKey(theme, source);
    const copy: CachedClientSvg = { id: entry.id, svg: entry.svg };
    this.touchMemory(key, copy);

    if (!this.storage) {
      return;
    }

    try {
      const serialized = JSON.stringify(copy);
      if (serialized.length > this.maxTotalChars) {
        return;
      }

      const index = this.readIndex().filter(item => item.key !== key);
      index.push({ key, len: serialized.length });
      this.evictToBudget(index);

      try {
        this.storage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
        this.storage.setItem(STORAGE_INDEX_KEY, JSON.stringify(index));
      } catch {
        // QuotaExceededError fallback: drop half of older entries and retry once
        const dropCount = Math.max(1, Math.floor(index.length / 2));
        for (let i = 0; i < dropCount && index.length > 1; i += 1) {
          const evicted = index.shift();
          if (evicted) {
            this.storage.removeItem(`${STORAGE_PREFIX}${evicted.key}`);
          }
        }
        try {
          this.storage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
          this.storage.setItem(STORAGE_INDEX_KEY, JSON.stringify(index));
        } catch {
          // Storage unavailable or full; keep memory entry only
        }
      }
    } catch {
      // Ignore storage failures in restricted environments
    }
  }

  clear(): void {
    this.memory.clear();
    if (!this.storage) return;

    try {
      const index = this.readIndex();
      for (const item of index) {
        this.storage.removeItem(`${STORAGE_PREFIX}${item.key}`);
      }
      this.storage.removeItem(STORAGE_INDEX_KEY);
    } catch {
      // ignore storage errors
    }
  }

  private touchMemory(key: string, entry: CachedClientSvg): void {
    this.memory.delete(key);
    this.memory.set(key, entry);
    while (this.memory.size > this.maxEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey === undefined) break;
      this.memory.delete(oldestKey);
    }
  }

  private readIndex(): StorageIndexEntry[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(STORAGE_INDEX_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is StorageIndexEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as StorageIndexEntry).key === "string" &&
          typeof (item as StorageIndexEntry).len === "number" &&
          Number.isFinite((item as StorageIndexEntry).len) &&
          (item as StorageIndexEntry).len >= 0
      );
    } catch {
      return [];
    }
  }

  private evictToBudget(index: StorageIndexEntry[]): void {
    if (!this.storage) return;
    let totalChars = index.reduce((sum, item) => sum + item.len, 0);

    while (
      index.length > 1 &&
      (index.length > this.maxEntries || totalChars > this.maxTotalChars)
    ) {
      const oldest = index.shift();
      if (!oldest) break;
      totalChars -= oldest.len;
      this.storage.removeItem(`${STORAGE_PREFIX}${oldest.key}`);
    }
  }
}
