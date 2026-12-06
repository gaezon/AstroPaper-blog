import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

type FontConfig = {
  name: string;
  font: string;
  weight: number;
  style: string;
};

type LoadedFont = {
  name: string;
  data: ArrayBuffer;
  weight: number;
  style: string;
};

const FETCH_TIMEOUT_MS = 10_000;

const SANS_FONTS: FontConfig[] = [
  {
    name: "IBM Plex Sans",
    font: "IBM+Plex+Sans",
    weight: 400,
    style: "normal",
  },
  {
    name: "IBM Plex Sans",
    font: "IBM+Plex+Sans",
    weight: 700,
    style: "normal",
  },
  {
    name: "Noto Sans SC",
    font: "Noto+Sans+SC",
    weight: 400,
    style: "normal",
  },
  {
    name: "Noto Sans SC",
    font: "Noto+Sans+SC",
    weight: 700,
    style: "normal",
  },
  { name: "Noto Sans", font: "Noto+Sans", weight: 400, style: "normal" },
  { name: "Noto Sans", font: "Noto+Sans", weight: 700, style: "normal" },
];

const SERIF_FONT_FAMILIES = [
  { name: "Newsreader", font: "Newsreader", weight: 500 },
  { name: "Noto Serif SC", font: "Noto+Serif+SC", weight: 600 },
] as const;

/**
 * Converts a WOFF (Web Open Font Format) font to TTF (TrueType Font) format.
 */
function convertWoffToTtf(buffer: Buffer): Buffer | null {
  if (buffer.length < 44) return null;
  if (buffer.toString("ascii", 0, 4) !== "wOFF") return null;

  const flavor = buffer.readUInt32BE(4);
  const numTables = buffer.readUInt16BE(12);
  const totalSfntSize = buffer.readUInt32BE(16);

  const entrySelector = Math.floor(Math.log2(numTables));
  const searchRange = Math.pow(2, entrySelector) * 16;
  const rangeShift = numTables * 16 - searchRange;

  const out = Buffer.alloc(totalSfntSize);
  out.writeUInt32BE(flavor, 0);
  out.writeUInt16BE(numTables, 4);
  out.writeUInt16BE(searchRange, 6);
  out.writeUInt16BE(entrySelector, 8);
  out.writeUInt16BE(rangeShift, 10);

  let tableDirOffset = 12;
  let tableDataOffset = 12 + numTables * 16;
  let offset = 44;

  for (let i = 0; i < numTables; i++) {
    const tag = buffer.toString("ascii", offset, offset + 4);
    const srcOffset = buffer.readUInt32BE(offset + 4);
    const compLength = buffer.readUInt32BE(offset + 8);
    const origLength = buffer.readUInt32BE(offset + 12);
    const checksum = buffer.readUInt32BE(offset + 16);

    const rawTable = buffer.subarray(srcOffset, srcOffset + compLength);
    const inflated =
      compLength === origLength
        ? rawTable
        : zlib.inflateSync(rawTable, {
            finishFlush: zlib.constants.Z_SYNC_FLUSH,
          });

    if (inflated.length !== origLength) {
      throw new Error(`WOFF inflate length mismatch for ${tag}`);
    }

    out.write(tag, tableDirOffset, 4, "ascii");
    out.writeUInt32BE(checksum, tableDirOffset + 4);
    out.writeUInt32BE(tableDataOffset, tableDirOffset + 8);
    out.writeUInt32BE(origLength, tableDirOffset + 12);

    inflated.copy(out, tableDataOffset);
    tableDirOffset += 16;
    tableDataOffset += origLength;

    const pad = (4 - (origLength % 4)) % 4;
    if (pad) {
      out.fill(0, tableDataOffset, tableDataOffset + pad);
      tableDataOffset += pad;
    }

    offset += 20;
  }

  return out;
}

const localFontCache = new Map<string, Promise<ArrayBuffer | null>>();

async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = init.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;

  return await fetch(input, { ...init, signal });
}

function getLocalFontPath(fontName: string, weight: number): string | null {
  if (fontName === "IBM+Plex+Sans") {
    return `node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${weight}-normal.woff`;
  }
  if (fontName === "Noto+Sans+SC") {
    return `node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-${weight}-normal.woff`;
  }
  if (fontName === "Noto+Sans") {
    return `node_modules/@fontsource/noto-sans/files/noto-sans-latin-${weight}-normal.woff`;
  }
  return null;
}

async function tryLoadLocalFont(
  fontName: string,
  weight: number
): Promise<ArrayBuffer | null> {
  const cacheKey = `${fontName}:${weight}`;
  let loadPromise = localFontCache.get(cacheKey);
  if (!loadPromise) {
    loadPromise = (async () => {
      const rel = getLocalFontPath(fontName, weight);
      if (!rel) return null;

      try {
        const fontBuffer = await fs.readFile(path.resolve(process.cwd(), rel));
        const tag = fontBuffer.toString("ascii", 0, 4);
        const usable =
          tag === "\x00\x01\x00\x00" || tag === "OTTO"
            ? fontBuffer
            : tag === "wOFF"
              ? convertWoffToTtf(fontBuffer)
              : null;

        if (!usable) return null;

        const view = usable.subarray(0);
        return view.buffer.slice(
          view.byteOffset,
          view.byteOffset + view.byteLength
        ) as ArrayBuffer;
      } catch (e) {
        console.error("Error loading local font:", e);
        return null;
      }
    })();
    localFontCache.set(cacheKey, loadPromise);
  }

  return await loadPromise;
}

async function loadGoogleFonts(text?: string): Promise<LoadedFont[]> {
  void text;
  const entries = await Promise.all(
    SANS_FONTS.map(async ({ name, font, weight, style }) => {
      const data = await tryLoadLocalFont(font, weight);
      if (!data || data.byteLength <= 1024) return null;
      return { name, data, weight, style };
    })
  );

  const fonts = entries.filter((entry): entry is LoadedFont => entry !== null);
  if (fonts.length === 0) {
    throw new Error(
      "Failed to load local @fontsource fonts for OG image rendering."
    );
  }
  return fonts;
}

/**
 * Loads display serif fonts as Google Fonts subsets containing only `text`.
 * Google serves TrueType (usable by Satori) to clients without a browser
 * User-Agent. Returns only the families that loaded, so callers must keep a
 * sans fallback in their font-family stack.
 */
export async function loadSerifFonts(text: string): Promise<LoadedFont[]> {
  const entries = await Promise.all(
    SERIF_FONT_FAMILIES.map(
      async ({ name, font, weight }): Promise<LoadedFont | null> => {
        try {
          const cssResponse = await fetchWithTimeout(
            `https://fonts.googleapis.com/css2?family=${font}:wght@${weight}&text=${encodeURIComponent(text)}`
          );
          if (!cssResponse.ok) return null;
          const css = await cssResponse.text();
          const url = css.match(
            /src:\s*url\(([^)]+)\)\s*format\('(?:opentype|truetype)'\)/
          )?.[1];
          if (!url) return null;
          const fontResponse = await fetchWithTimeout(url);
          if (!fontResponse.ok) return null;
          const data = await fontResponse.arrayBuffer();
          if (data.byteLength <= 1024) return null;
          return { name, data, weight, style: "normal" };
        } catch {
          return null;
        }
      }
    )
  );

  const fonts = entries.filter((entry): entry is LoadedFont => entry !== null);
  if (fonts.length < SERIF_FONT_FAMILIES.length) {
    console.warn(
      "Some OG serif fonts failed to load; titles fall back to sans glyphs."
    );
  }
  return fonts;
}

export default loadGoogleFonts;
