#!/usr/bin/env tsx

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { SITE } from "../src/config";
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  INDEXNOW_KEY_FILE,
} from "../src/config/indexnow";

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

const DEFAULT_SITEMAP_PATH = ".vercel/output/static/sitemap-0.xml";
const LOC_TAG_RE = /<loc>([^<]+)<\/loc>/g;
const XML_ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};
const MAX_URLS_PER_BATCH = 10_000;
const KEY_CHECK_MAX_ATTEMPTS = 5;
const KEY_CHECK_DELAY_MS = 5_000;

function decodeXmlEntities(value: string): string {
  return value.replace(
    /&(amp|lt|gt|quot|apos);/g,
    match => XML_ENTITY_MAP[match] ?? match
  );
}

/**
 * Extract unique, canonical HTTP(S) URLs from sitemap XML matching expectedHost.
 */
export function extractUrlsFromSitemapXml(
  xml: string,
  expectedHost: string
): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const match of xml.matchAll(LOC_TAG_RE)) {
    const rawUrl = decodeXmlEntities(match[1].trim());
    if (!rawUrl) continue;

    try {
      const parsed = new URL(rawUrl);
      if (parsed.host !== expectedHost) continue;
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      const canonical = parsed.href;
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      urls.push(canonical);
    } catch {
      continue;
    }
  }

  return urls;
}

export function buildIndexNowPayload({
  host,
  key,
  keyLocation,
  urlList,
}: IndexNowPayload): IndexNowPayload {
  return {
    host,
    key,
    keyLocation,
    urlList: urlList.slice(0, MAX_URLS_PER_BATCH),
  };
}

function parseCliArgs(argv: string[]): {
  dryRun: boolean;
  sitemapPath: string;
} {
  let dryRun = false;
  let sitemapPath = DEFAULT_SITEMAP_PATH;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--sitemap" && argv[i + 1]) {
      sitemapPath = argv[i + 1];
      i += 1;
    }
  }

  return { dryRun, sitemapPath };
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolvePromise => setTimeout(resolvePromise, ms));
}

async function verifyLiveKeyFile(
  keyLocation: string,
  expectedKey: string
): Promise<void> {
  let lastStatus = "unknown";

  for (let attempt = 1; attempt <= KEY_CHECK_MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(keyLocation, {
        headers: { "cache-control": "no-cache" },
      });
      if (response.ok) {
        const body = (await response.text()).trim();
        if (body === expectedKey) {
          console.log(`Verified IndexNow key file at ${keyLocation}`);
          return;
        }
        lastStatus = `HTTP ${response.status} with unexpected body`;
      } else {
        lastStatus = `HTTP ${response.status}`;
      }
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : String(error);
    }

    if (attempt < KEY_CHECK_MAX_ATTEMPTS) {
      console.log(
        `Waiting for key file propagation (${lastStatus}), retrying in ${KEY_CHECK_DELAY_MS / 1000}s...`
      );
      await sleep(KEY_CHECK_DELAY_MS);
    }
  }

  throw new Error(
    `IndexNow key verification failed at ${keyLocation}: ${lastStatus}`
  );
}

async function submitToIndexNow(payload: IndexNowPayload): Promise<void> {
  const response = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(payload),
  });

  if (response.status !== 200 && response.status !== 202) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `IndexNow submission failed with HTTP ${response.status}: ${body}`
    );
  }

  console.log(
    `Submitted ${payload.urlList.length} URLs to IndexNow (HTTP ${response.status}).`
  );
}

async function main(): Promise<void> {
  const { dryRun, sitemapPath } = parseCliArgs(process.argv.slice(2));
  const siteUrl = new URL(SITE.website);
  const host = siteUrl.host;
  const keyLocation = new URL(INDEXNOW_KEY_FILE, siteUrl).href;

  const xml = await readFile(resolve(sitemapPath), "utf-8");
  const urlList = extractUrlsFromSitemapXml(xml, host);
  if (urlList.length === 0) {
    throw new Error(`No URLs for host ${host} found in ${sitemapPath}`);
  }

  const payload = buildIndexNowPayload({
    host,
    key: INDEXNOW_KEY,
    keyLocation,
    urlList,
  });

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          endpoint: INDEXNOW_ENDPOINT,
          urlCount: payload.urlList.length,
          payload,
        },
        null,
        2
      )
    );
    return;
  }

  await verifyLiveKeyFile(keyLocation, INDEXNOW_KEY);
  await submitToIndexNow(payload);
}

const entryScriptPath = process.argv[1];

if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(resolve(entryScriptPath)).href
) {
  await main();
}
