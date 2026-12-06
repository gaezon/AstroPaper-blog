#!/usr/bin/env tsx
/**
 * 预构建脚本：获取所有远程图片尺寸
 *
 * 扫描所有文章（.md / .mdx）中的远程图片，获取其尺寸并保存到缓存文件
 * 构建时 rehype 插件将读取这些缓存的尺寸信息
 */

import { lookup as dnsLookup } from "node:dns/promises";
import fs from "node:fs/promises";
import http, {
  type ClientRequest,
  type IncomingMessage,
  type RequestOptions,
} from "node:http";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import probe from "probe-image-size";
import { POST_GLOB_EXT } from "../src/utils/post-extensions";

const SCRIPT_DIR = import.meta.dirname;
const CACHE_FILE = path.join(
  SCRIPT_DIR,
  "../src/utils/generated/imageSizes.json"
);
const BLOG_DIR = path.join(SCRIPT_DIR, "../src/data/blog");
const IMAGE_REGEX = /!\[([^\]]*)\]\(([^)]+)\)/g;

interface ImageSize {
  width: number;
  height: number;
}

type ImageSizeCache = Record<string, ImageSize>;

export function extractImageUrl(target: string): string | null {
  const trimmed = target.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("<")) {
    const endIndex = trimmed.indexOf(">");
    if (endIndex === -1) return null;
    return trimmed.slice(1, endIndex).trim() || null;
  }

  return trimmed.split(/\s+/)[0] || null;
}

function isPrivateOrReservedIPv4(b1: number, b2: number): boolean {
  return (
    b1 === 0 || // 0.0.0.0/8 ("this network")
    b1 === 10 || // 10.0.0.0/8 (private)
    (b1 === 100 && b2 >= 64 && b2 <= 127) || // 100.64.0.0/10 (carrier-grade NAT)
    b1 === 127 || // 127.0.0.0/8 (loopback)
    (b1 === 169 && b2 === 254) || // 169.254.0.0/16 (link-local / cloud metadata)
    (b1 === 172 && b2 >= 16 && b2 <= 31) || // 172.16.0.0/12 (private)
    (b1 === 192 && b2 === 168) || // 192.168.0.0/16 (private)
    (b1 === 198 && (b2 === 18 || b2 === 19)) || // 198.18.0.0/15 (benchmarking)
    b1 >= 224 // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  );
}

function parseIPv6Groups(ip: string): number[] | null {
  const parts = ip.split("::");
  if (parts.length > 2) return null;

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return [];
    const tokens = segment.split(":");
    const groups: number[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.includes(".")) {
        if (i !== tokens.length - 1 || net.isIP(token) !== 4) return null;
        const octets = token.split(".").map(n => Number.parseInt(n, 10));
        groups.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(token)) return null;
        groups.push(Number.parseInt(token, 16));
      }
    }

    return groups;
  };

  const left = parseSegment(parts[0]);
  if (!left) return null;

  if (parts.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseSegment(parts[1]);
  if (!right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...Array<number>(missing).fill(0), ...right];
}

export function isSafeIPAddress(ip: string): boolean {
  const bare = ip.trim().replace(/^\[|\]$/g, "");
  if (!bare || bare.includes("%")) {
    return false;
  }

  const family = net.isIP(bare);
  if (family === 4) {
    const octets = bare.split(".").map(part => Number.parseInt(part, 10));
    if (
      octets.length !== 4 ||
      octets.some(octet => Number.isNaN(octet) || octet < 0 || octet > 255)
    ) {
      return false;
    }
    return !isPrivateOrReservedIPv4(octets[0], octets[1]);
  }

  if (family === 6) {
    const groups = parseIPv6Groups(bare);
    if (!groups) return false;

    const isAllZeroPrefix = (count: number) =>
      groups.slice(0, count).every(group => group === 0);

    // :: (unspecified) and ::1 (loopback)
    if (isAllZeroPrefix(7) && (groups[7] === 0 || groups[7] === 1)) {
      return false;
    }

    // fe80::/10 link-local, fc00::/7 ULA, ff00::/8 multicast
    if (
      (groups[0] & 0xffc0) === 0xfe80 ||
      (groups[0] & 0xfe00) === 0xfc00 ||
      (groups[0] & 0xff00) === 0xff00
    ) {
      return false;
    }

    // ::ffff:0:0/96 IPv4-mapped IPv6
    if (isAllZeroPrefix(5) && groups[5] === 0xffff) {
      return !isPrivateOrReservedIPv4(groups[6] >>> 8, groups[6] & 0xff);
    }

    // ::/96 IPv4-compatible IPv6
    if (isAllZeroPrefix(6)) {
      return !isPrivateOrReservedIPv4(groups[6] >>> 8, groups[6] & 0xff);
    }

    // 64:ff9b::/96 NAT64 well-known prefix
    if (
      groups[0] === 0x0064 &&
      groups[1] === 0xff9b &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0
    ) {
      return !isPrivateOrReservedIPv4(groups[6] >>> 8, groups[6] & 0xff);
    }

    // 2002::/16 6to4 embedded IPv4
    if (groups[0] === 0x2002) {
      return !isPrivateOrReservedIPv4(groups[1] >>> 8, groups[1] & 0xff);
    }

    return true;
  }

  return false;
}

/**
 * 验证 URL 是否安全（防止 SSRF）
 */
export function isSafeURL(urlString: string): boolean {
  try {
    const url = new URL(urlString);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return false;
    }

    if (url.username || url.password) {
      return false;
    }

    const hostname = url.hostname.toLowerCase().replace(/\.+$/, "");
    const bareHost = hostname.replace(/^\[|\]$/g, "");
    if (!bareHost) {
      return false;
    }

    if (
      bareHost === "localhost" ||
      bareHost.endsWith(".localhost") ||
      bareHost.endsWith(".local")
    ) {
      return false;
    }

    // 十进制/十六进制整数 IP（如 2130706433 / 0x7f000001 / 0）
    if (/^\d+$/.test(bareHost) || /^0x[0-9a-f]+$/i.test(bareHost)) {
      const num = bareHost.startsWith("0x")
        ? Number.parseInt(bareHost, 16)
        : Number.parseInt(bareHost, 10);
      if (num < 0 || num > 0xffffffff) return false;
      const dotted = [
        (num >>> 24) & 0xff,
        (num >>> 16) & 0xff,
        (num >>> 8) & 0xff,
        num & 0xff,
      ].join(".");
      return isSafeIPAddress(dotted);
    }

    if (net.isIP(bareHost) !== 0) {
      return isSafeIPAddress(bareHost);
    }

    return true;
  } catch {
    return false;
  }
}

export function scanMarkdownContent(content: string): string[] {
  const urls: string[] = [];

  IMAGE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = null;

  while ((match = IMAGE_REGEX.exec(content)) !== null) {
    const url = extractImageUrl(match[2] ?? "");
    if (!url) continue;

    if (
      (url.startsWith("http://") || url.startsWith("https://")) &&
      isSafeURL(url)
    ) {
      urls.push(url);
    }
  }

  return urls;
}

async function scanMarkdownFile(filePath: string): Promise<string[]> {
  const content = await fs.readFile(filePath, "utf-8");
  return scanMarkdownContent(content);
}

async function scanDirectory(dir: string): Promise<string[]> {
  const files: string[] = [];

  for await (const relativePath of fs.glob(`**/[^_]*.${POST_GLOB_EXT}`, {
    cwd: dir,
  })) {
    files.push(path.join(dir, relativePath));
  }

  files.sort();
  return files;
}

export interface ResolvedHostAddress {
  address: string;
  family: 4 | 6;
}

export type HostLookupFn = (
  hostname: string,
  options: { all: true; verbatim: true }
) => Promise<Array<{ address: string; family: number }>>;

export type SafeRequestFn = (
  protocol: "http:" | "https:",
  options: RequestOptions & { servername?: string },
  callback: (res: IncomingMessage) => void
) => ClientRequest;

export interface ProbeRemoteImageOptions {
  timeoutMs?: number;
  maxRedirects?: number;
  lookup?: HostLookupFn;
  requestFn?: SafeRequestFn;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_REDIRECTS = 5;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

const defaultRequestFn: SafeRequestFn = (protocol, options, callback) =>
  protocol === "https:"
    ? https.request(options, callback)
    : http.request(options, callback);

const defaultDnsLookup: HostLookupFn = (hostname, options) =>
  dnsLookup(hostname, options);

export async function resolveSafeAddress(
  url: URL,
  lookupFn: HostLookupFn = defaultDnsLookup
): Promise<ResolvedHostAddress> {
  const bareHost = url.hostname
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^\[|\]$/g, "");

  const literalFamily = net.isIP(bareHost);
  if (literalFamily === 4 || literalFamily === 6) {
    if (!isSafeIPAddress(bareHost)) {
      throw new Error(`Unsafe IP address: ${bareHost}`);
    }
    return { address: bareHost, family: literalFamily };
  }

  const records = await lookupFn(bareHost, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error(`DNS resolution returned no addresses for ${bareHost}`);
  }

  for (const record of records) {
    if (!isSafeIPAddress(record.address)) {
      throw new Error(
        `Unsafe DNS resolution for ${bareHost}: ${record.address}`
      );
    }
  }

  const first = records[0];
  const family = first.family === 6 || net.isIP(first.address) === 6 ? 6 : 4;
  return { address: first.address, family };
}

function createPinnedLookup(
  resolved: ResolvedHostAddress
): NonNullable<RequestOptions["lookup"]> {
  return (_hostname, options, callback) => {
    const wantsAll =
      typeof options === "object" &&
      options !== null &&
      "all" in options &&
      Boolean(options.all);

    if (wantsAll) {
      (
        callback as (
          err: NodeJS.ErrnoException | null,
          addresses: Array<{ address: string; family: number }>
        ) => void
      )(null, [{ address: resolved.address, family: resolved.family }]);
      return;
    }

    (
      callback as (
        err: NodeJS.ErrnoException | null,
        address: string,
        family: number
      ) => void
    )(null, resolved.address, resolved.family);
  };
}

type HopResult =
  { kind: "size"; size: ImageSize } | { kind: "redirect"; location: string };

async function probeSingleHop(
  parsedUrl: URL,
  resolved: ResolvedHostAddress,
  timeoutMs: number,
  requestFn: SafeRequestFn
): Promise<HopResult> {
  const protocol = parsedUrl.protocol as "http:" | "https:";
  const bareHost = parsedUrl.hostname.replace(/^\[|\]$/g, "");
  const isIpLiteral = net.isIP(bareHost) !== 0;

  return new Promise<HopResult>((resolvePromise, rejectPromise) => {
    let settled = false;
    let activeRes: IncomingMessage | undefined;

    const cleanupStreams = () => {
      activeRes?.destroy();
      req.destroy();
    };

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupStreams();
      rejectPromise(error instanceof Error ? error : new Error(String(error)));
    };

    const succeed = (result: HopResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupStreams();
      resolvePromise(result);
    };

    const requestOptions: RequestOptions & { servername?: string } = {
      protocol,
      hostname: bareHost,
      port: parsedUrl.port ? Number.parseInt(parsedUrl.port, 10) : undefined,
      path: `${parsedUrl.pathname}${parsedUrl.search}`,
      method: "GET",
      lookup: createPinnedLookup(resolved),
      headers: {
        "User-Agent": "astropaper-image-size-fetcher",
        "Accept-Encoding": "identity",
      },
      ...(protocol === "https:" && !isIpLiteral
        ? { servername: bareHost }
        : {}),
    };

    const req = requestFn(protocol, requestOptions, res => {
      activeRes = res;
      res.on("error", err => {
        if (!settled) fail(err);
      });

      const remoteAddress = res.socket?.remoteAddress;
      if (!remoteAddress || !isSafeIPAddress(remoteAddress)) {
        fail(
          new Error(
            `Blocked unsafe remote address on response: ${String(remoteAddress)}`
          )
        );
        return;
      }

      const statusCode = res.statusCode ?? 0;
      if (REDIRECT_STATUS_CODES.has(statusCode)) {
        const locationHeader = res.headers.location;
        const location = Array.isArray(locationHeader)
          ? locationHeader[0]
          : locationHeader;
        if (!location) {
          fail(new Error(`Redirect (${statusCode}) missing Location header`));
          return;
        }
        succeed({ kind: "redirect", location });
        return;
      }

      if (statusCode !== 200) {
        fail(new Error(`Unexpected HTTP status code: ${statusCode}`));
        return;
      }

      probe(res, true)
        .then(result =>
          succeed({
            kind: "size",
            size: { width: result.width, height: result.height },
          })
        )
        .catch(err => fail(err));
    });

    const timer = setTimeout(() => {
      fail(new Error(`Timed out probing image size after ${timeoutMs}ms`));
    }, timeoutMs);

    req.on("socket", socket => {
      const verifySocketAddress = () => {
        const remoteAddress = socket.remoteAddress;
        if (!remoteAddress || !isSafeIPAddress(remoteAddress)) {
          fail(
            new Error(
              `Blocked unsafe remote address on connect: ${String(remoteAddress)}`
            )
          );
        }
      };

      if (socket.remoteAddress) {
        verifySocketAddress();
      } else {
        socket.once("connect", verifySocketAddress);
      }
    });

    req.on("error", err => {
      if (!settled) fail(err);
    });

    req.end();
  });
}

export async function probeRemoteImageSize(
  urlString: string,
  options: ProbeRemoteImageOptions = {}
): Promise<ImageSize> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const lookupFn = options.lookup ?? defaultDnsLookup;
  const requestFn = options.requestFn ?? defaultRequestFn;

  let currentUrl = urlString;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafeURL(currentUrl)) {
      throw new Error(`Unsafe image URL blocked: ${currentUrl}`);
    }

    const parsedUrl = new URL(currentUrl);
    const resolved = await resolveSafeAddress(parsedUrl, lookupFn);
    const hopResult = await probeSingleHop(
      parsedUrl,
      resolved,
      timeoutMs,
      requestFn
    );

    if (hopResult.kind === "size") {
      return hopResult.size;
    }

    if (hop >= maxRedirects) {
      throw new Error(`Exceeded maximum redirects (${maxRedirects})`);
    }

    currentUrl = new URL(hopResult.location, currentUrl).href;
  }

  throw new Error(`Exceeded maximum redirects (${maxRedirects})`);
}

export async function fetchImageSize(
  url: string,
  options?: ProbeRemoteImageOptions
): Promise<ImageSize | null> {
  try {
    console.log(`  📏 获取尺寸: ${url}`);
    return await probeRemoteImageSize(url, options);
  } catch (error) {
    console.error(`  ❌ 获取失败: ${url}`);
    if (error instanceof Error) {
      console.error(`     错误: ${error.message}`);
    }
    return null;
  }
}

async function main() {
  console.log("🖼️  开始获取远程图片尺寸...\n");

  await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });

  let rawCacheContent = "";
  let existingCache: ImageSizeCache = {};
  try {
    rawCacheContent = await fs.readFile(CACHE_FILE, "utf-8");
    existingCache = JSON.parse(rawCacheContent);
    console.log(
      `📦 已加载现有缓存: ${Object.keys(existingCache).length} 张图片\n`
    );
  } catch {
    console.log("📦 无现有缓存，将创建新缓存\n");
  }

  const isCI = Boolean(process.env.CI || process.env.GITHUB_ACTIONS);

  console.log("🔍 扫描文章文件 (.md / .mdx)...");
  const postFiles = await scanDirectory(BLOG_DIR);
  console.log(`   找到 ${postFiles.length} 个文章文件\n`);

  const allUrls = new Set<string>();
  for (const file of postFiles) {
    for (const url of await scanMarkdownFile(file)) {
      allUrls.add(url);
    }
  }

  const urlsArray = Array.from(allUrls);
  console.log(`🌐 发现 ${urlsArray.length} 个唯一远程图片\n`);

  const missingCacheEntries = urlsArray.filter(
    url => !existingCache[url]?.width || !existingCache[url]?.height
  );

  // 仅在非 CI 下允许 mtime 快速跳过；但若缓存存在缺失项仍继续补齐
  if (!isCI && Object.keys(existingCache).length > 0) {
    try {
      const cacheStat = await fs.stat(CACHE_FILE);
      let latestMTimeMs = 0;
      for (const file of postFiles) {
        const stat = await fs.stat(file);
        latestMTimeMs = Math.max(latestMTimeMs, stat.mtimeMs);
      }

      if (postFiles.length > 0 && latestMTimeMs <= cacheStat.mtimeMs) {
        if (missingCacheEntries.length === 0) {
          console.log("⏭️  文章未更新，且缓存完整，跳过远程图片尺寸扫描");
          return;
        }

        console.log(
          `⚠️  检测到 ${missingCacheEntries.length} 张图片缓存缺失，将继续补齐`
        );
      }
    } catch {
      // 忽略 stat 失败并继续完整扫描流程
    }
  }

  if (isCI) {
    if (missingCacheEntries.length > 0) {
      console.error(`\n❌ CI 环境禁止网络请求！`);
      console.error(`\n检测到 ${missingCacheEntries.length} 张未缓存的图片：`);
      missingCacheEntries.forEach(url => console.error(`  - ${url}`));
      console.error(`\n请在本地运行以下命令后提交更新的缓存文件：`);
      console.error(`  pnpm fetch:image-sizes\n`);
      process.exit(1);
    }

    console.log(`✅ CI 缓存校验通过：所有 ${urlsArray.length} 张图片均已缓存`);
    return;
  }

  const newCache: ImageSizeCache = { ...existingCache };
  let fetched = 0;
  let skipped = 0;
  let failed = 0;

  for (const url of urlsArray) {
    if (existingCache[url]?.width && existingCache[url]?.height) {
      console.log(`  ⏭️  跳过（已缓存）: ${url}`);
      skipped++;
      continue;
    }

    const size = await fetchImageSize(url);
    if (size) {
      newCache[url] = size;
      fetched++;
    } else {
      failed++;
    }

    await new Promise(resolve => setTimeout(resolve, 200));
  }

  const sortedCache: ImageSizeCache = {};
  for (const key of Object.keys(newCache).sort()) {
    sortedCache[key] = newCache[key];
  }

  const newCacheContent = JSON.stringify(sortedCache, null, 2);

  if (rawCacheContent.trim() !== newCacheContent.trim()) {
    await fs.writeFile(CACHE_FILE, newCacheContent);
    console.log("\n✅ 完成！");
    console.log(`   新获取: ${fetched} 张`);
    console.log(`   已缓存: ${skipped} 张`);
    console.log(`   失败: ${failed} 张`);
    console.log(`   总计: ${Object.keys(newCache).length} 张`);
    console.log(`\n💾 缓存已保存到: ${CACHE_FILE}`);
  } else {
    console.log("\n✅ 完成！");
    console.log(`   所有 ${Object.keys(newCache).length} 张图片已缓存`);
    console.log(`\n⏭️  跳过写入（缓存内容未变更）`);
  }

  if (isCI && failed > 0) {
    console.error(`\n⚠️  CI 环境检测到 ${failed} 张图片获取失败，构建中止`);
    process.exit(1);
  }
}

const entryScriptPath = process.argv[1];

if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(path.resolve(entryScriptPath)).href
) {
  main().catch(error => {
    console.error("❌ 脚本执行失败:", error);
    process.exit(1);
  });
}
