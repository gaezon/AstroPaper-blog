import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "../src/config/indexnow";

/**
 * Sitemap 测试
 *
 * ⚠️ 依赖：此测试依赖构建产物 .vercel/output/static/sitemap-0.xml
 * 运行前请先执行: pnpm build
 * 或使用: pnpm test:sitemap (会自动构建)
 *
 * 验证 sitemap-0.xml 中的 hreflang 标签生成逻辑是否符合预期
 */
test.describe("Sitemap hreflang 验证", () => {
  const sitemapPath = path.resolve(".vercel/output/static/sitemap-0.xml");

  test.beforeAll(() => {
    // 检查 sitemap 文件是否存在
    if (!fs.existsSync(sitemapPath)) {
      throw new Error(
        `Sitemap 文件不存在: ${sitemapPath}\n` +
          `请先运行构建: pnpm build\n` +
          `或使用: pnpm test:sitemap`
      );
    }

    // CI 环境跳过时效性检查（假设刚完成构建）
    // 本地环境检查文件是否在合理时间内生成
    const skipFreshnessCheck =
      process.env.CI || process.env.SKIP_SITEMAP_FRESHNESS_CHECK;

    if (!skipFreshnessCheck) {
      const stats = fs.statSync(sitemapPath);
      const fileAge = Date.now() - stats.mtimeMs;
      // 本地环境使用 30 分钟阈值，避免慢速构建导致误报
      const thresholdMinutes = parseInt(
        process.env.SITEMAP_FRESHNESS_MINUTES || "30",
        10
      );
      const threshold = thresholdMinutes * 60 * 1000;

      if (fileAge > threshold) {
        throw new Error(
          `Sitemap 文件过期（${Math.floor(fileAge / 60000)}分钟前生成）\n` +
            `请重新构建以运行测试: pnpm build\n` +
            `或使用: pnpm test:sitemap\n` +
            `提示：可设置 SKIP_SITEMAP_FRESHNESS_CHECK=1 跳过此检查`
        );
      }
    }
  });

  test("sitemap 文件应存在", async () => {
    expect(fs.existsSync(sitemapPath)).toBe(true);
  });

  test("sitemap 逻辑验证", async () => {
    const content = fs.readFileSync(sitemapPath, "utf-8");

    // 辅助函数：提取特定 <loc> 的 <url> 块内容
    const findUrlBlock = (loc: string) => {
      const escapedLoc = loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(
        `<url>\\s*<loc>${escapedLoc}</loc>(.*?)</url>`,
        "s"
      );
      const match = content.match(regex);
      return match ? match[1] : null;
    };

    // 1. 验证双语文章 (存在于 mapping 中)
    // 示例：Tailscale 文章 (zh: /posts/tailscale-site-to-site-connect/, en: /en/posts/tailscale-site-to-site-openwrt-p2p/)
    const bilingualPost = findUrlBlock(
      "https://blog.gaazeon.com/posts/tailscale-site-to-site-connect/"
    );
    expect(bilingualPost).not.toBeNull();
    if (bilingualPost) {
      expect(bilingualPost).toContain('hreflang="zh-CN"');
      expect(bilingualPost).toContain('hreflang="en"');
      expect(bilingualPost).toContain('hreflang="x-default"');
      expect(bilingualPost).toContain(
        'href="https://blog.gaazeon.com/en/posts/tailscale-site-to-site-openwrt-p2p/"'
      );
    }

    // 2. 验证单语言文章 (不存在于 mapping 中)
    // 示例：Upgrade AstroPaper 文章 (只有中文版)
    const singleLangPost = findUrlBlock(
      "https://blog.gaazeon.com/posts/upgrade-astropaper-git/"
    );
    expect(singleLangPost).not.toBeNull();
    if (singleLangPost) {
      // 不应包含指向不存在的英文版的 alternate 链接
      expect(singleLangPost).not.toContain('hreflang="en"');
    }

    // 3. 验证结构页面 (首页)
    const homeNode = findUrlBlock("https://blog.gaazeon.com/");
    expect(homeNode).not.toBeNull();
    if (homeNode) {
      expect(homeNode).toContain('hreflang="zh-CN"');
      expect(homeNode).toContain('hreflang="en"');
      expect(homeNode).toContain('hreflang="x-default"');
    }

    // 4. 验证标签详情页 (应被过滤，不生成 alternates)
    const tagDetail = findUrlBlock("https://blog.gaazeon.com/tags/ai/");
    expect(tagDetail).not.toBeNull();
    if (tagDetail) {
      expect(tagDetail).not.toContain('hreflang="en"');
    }

    // 5. 验证标签列表页 (应保留 alternates)
    const tagList = findUrlBlock("https://blog.gaazeon.com/tags/");
    expect(tagList).not.toBeNull();
    if (tagList) {
      expect(tagList).toContain('hreflang="zh-CN"');
      expect(tagList).toContain('hreflang="en"');
    }

    // 6. 验证文章与列表页包含 <lastmod>
    expect(bilingualPost).toContain("<lastmod>");
    expect(singleLangPost).toContain("<lastmod>");
    expect(homeNode).toContain("<lastmod>");

    // 7. 验证超出英文页数的分页不生成指向不存在 /en/posts/3/ 的 hreflang
    const zhPageThree = findUrlBlock("https://blog.gaazeon.com/posts/3/");
    expect(zhPageThree).not.toBeNull();
    if (zhPageThree) {
      expect(zhPageThree).not.toContain('hreflang="en"');
      expect(zhPageThree).toContain("<lastmod>");
    }
  });

  test("动态生成的 llms.txt、llms-full.txt 与 index.md 包含真实文章目录", async () => {
    const staticRoot = path.resolve(".vercel/output/static");
    for (const filename of ["llms.txt", "llms-full.txt", "index.md"]) {
      const filePath = path.join(staticRoot, filename);
      expect(fs.existsSync(filePath), `Missing ${filename}`).toBe(true);
      const body = fs.readFileSync(filePath, "utf-8");
      expect(body).toContain(
        "https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/"
      );
      expect(body).toContain("https://blog.gaazeon.com/en/posts/ibkr-drip/");
    }
  });

  test("构建产物包含 IndexNow 验证密钥文件", async () => {
    const staticRoot = path.resolve(".vercel/output/static");
    const keyFilePath = path.join(staticRoot, INDEXNOW_KEY_FILE);
    expect(fs.existsSync(keyFilePath), `Missing ${INDEXNOW_KEY_FILE}`).toBe(
      true
    );
    expect(fs.readFileSync(keyFilePath, "utf-8").trim()).toBe(INDEXNOW_KEY);
  });

  test("noindex 的译文缺失提示页不进入 sitemap", async () => {
    const content = fs.readFileSync(sitemapPath, "utf-8");
    expect(content).not.toContain("translation-not-found");

    for (const page of [
      "translation-not-found/index.html",
      "en/translation-not-found/index.html",
    ]) {
      const html = fs.readFileSync(
        path.resolve(".vercel/output/static", page),
        "utf-8"
      );
      expect(html).toContain('<meta name="robots" content="noindex,follow">');
      expect(html).not.toContain('<link rel="alternate" hreflang=');
    }
  });
});

test.describe("Vercel 构建产物静态资源缓存契约", () => {
  type VercelRoute = {
    src?: string;
    dest?: string;
    status?: number;
    handle?: string;
    continue?: boolean;
    headers?: Record<string, string>;
  };

  type VercelConfig = {
    version: number;
    routes: VercelRoute[];
  };

  test("真实 _astro 哈希静态资源在 filesystem 之前匹配 immutable cache-control", () => {
    const configPath = path.resolve(".vercel/output/config.json");
    const astroDir = path.resolve(".vercel/output/static/_astro");

    expect(fs.existsSync(configPath)).toBe(true);
    expect(fs.existsSync(astroDir)).toBe(true);

    const assets = fs.readdirSync(astroDir);
    const sampleJs = assets.find(name => name.endsWith(".js"));
    const sampleCss = assets.find(name => name.endsWith(".css"));
    expect(sampleJs).toBeDefined();
    expect(sampleCss).toBeDefined();

    const config = JSON.parse(
      fs.readFileSync(configPath, "utf-8")
    ) as VercelConfig;
    const filesystemIndex = config.routes.findIndex(
      route => route.handle === "filesystem"
    );
    expect(filesystemIndex).toBeGreaterThan(-1);

    const preFilesystemRoutes = config.routes.slice(0, filesystemIndex);
    const computePreFilesystemHeaders = (pathname: string) => {
      const merged = new Map<string, string>();
      for (const route of preFilesystemRoutes) {
        if (!route.src || !new RegExp(route.src).test(pathname)) continue;
        for (const [key, value] of Object.entries(route.headers ?? {})) {
          merged.set(key.toLowerCase(), value);
        }
        if (!route.continue) {
          break;
        }
      }
      return merged;
    };

    for (const assetName of [sampleJs!, sampleCss!]) {
      const headers = computePreFilesystemHeaders(`/_astro/${assetName}`);
      expect(headers.get("cache-control")).toBe(
        "public, max-age=31536000, immutable"
      );
      expect(headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  test("Pagefind UI CSS 不泄漏到非搜索页共享样式表中且在搜索页按需加载", () => {
    const staticRoot = path.resolve(".vercel/output/static");
    const astroDir = path.resolve(staticRoot, "_astro");
    const extractStylesheetHrefs = (html: string) =>
      Array.from(
        html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g),
        match => match[1]
      );

    for (const page of ["index.html", "en/index.html"]) {
      const html = fs.readFileSync(path.join(staticRoot, page), "utf-8");
      const hrefs = extractStylesheetHrefs(html);
      expect(hrefs.length).toBeGreaterThan(0);

      for (const href of hrefs) {
        const cssPath = path.join(staticRoot, href.replace(/^\//, ""));
        expect(fs.existsSync(cssPath)).toBe(true);
        const css = fs.readFileSync(cssPath, "utf-8");
        expect(css).not.toContain(".pagefind-ui");
      }
    }

    for (const page of ["search/index.html", "en/search/index.html"]) {
      const html = fs.readFileSync(path.join(staticRoot, page), "utf-8");
      expect(html).toContain("#pagefind-search");
      expect(html).toContain("--pagefind-ui-font:");

      for (const href of extractStylesheetHrefs(html)) {
        const cssPath = path.join(staticRoot, href.replace(/^\//, ""));
        const css = fs.readFileSync(cssPath, "utf-8");
        expect(css).not.toContain(".pagefind-ui__search-input");
      }
    }

    const pagefindCssAssets = fs
      .readdirSync(astroDir)
      .filter(name => name.endsWith(".css"))
      .filter(name =>
        fs
          .readFileSync(path.join(astroDir, name), "utf-8")
          .includes(".pagefind-ui__search-input")
      );
    expect(pagefindCssAssets.length).toBeGreaterThan(0);
  });
});
