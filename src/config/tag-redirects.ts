// Permanent redirects for tag pages retired by the 2026-12 tag consolidation.
// Every key is a tag slug that no longer exists; every value is the tag it was
// merged into. Keep keys out of current tags, or the redirect would shadow a
// live tag page (tests/unit/legacy-tag-redirects.spec.ts guards this).

type LegacyTagMap = Record<string, string>;

const ZH_LEGACY_TAGS: LegacyTagMap = {
  karakeep: "自托管",
  hoarder: "自托管",
  cubox替代: "自托管",
  nas: "自托管",
  数字囤积: "自托管",
  自建服务: "自托管",
  selfhost: "自托管",
  "docker-compose": "自托管",
  青龙面板: "自托管",
  tailscale: "自托管",
  网络: "自托管",
  openwrt: "自托管",
  隐私保护: "隐私",
  notion: "ai",
  mcp: "ai",
  llm: "ai",
  "gpt-ai": "ai",
  自动化: "效率工具",
  hapigo: "效率工具",
  raycast: "效率工具",
  "mac-os-启动器": "效率工具",
  美股: "投资",
  ibkr: "投资",
  股息再投资: "投资",
  drip: "投资",
  obs: "直播",
  安全播出: "直播",
  延时直播: "直播",
  blog: "博客",
  astro: "博客",
  astropaper: "博客",
  git: "开发",
  thinking: "随笔",
};

const EN_LEGACY_TAGS: LegacyTagMap = {
  karakeep: "self-hosting",
  hoarder: "self-hosting",
  "cubox-alternative": "self-hosting",
  nas: "self-hosting",
  "digital-hoarding": "self-hosting",
  selfhost: "self-hosting",
  "docker-compose": "self-hosting",
  qinglong: "self-hosting",
  tailscale: "self-hosting",
  networking: "self-hosting",
  openwrt: "self-hosting",
  notion: "ai",
  mcp: "ai",
  llm: "ai",
  "gpt-ai": "ai",
  automation: "productivity",
  hapigo: "productivity",
  raycast: "productivity",
  "macos-launcher": "productivity",
  "us-stocks": "investing",
  ibkr: "investing",
  dividends: "investing",
  drip: "investing",
  obs: "live-streaming",
  "safe-broadcast": "live-streaming",
  delay: "live-streaming",
  blog: "blogging",
  thinking: "essays",
};

export const LEGACY_TAG_MAPS = {
  "zh-CN": ZH_LEGACY_TAGS,
  en: EN_LEGACY_TAGS,
} as const;

function toRedirects(prefix: string, map: LegacyTagMap) {
  return Object.fromEntries(
    Object.entries(map).map(([from, to]) => [
      `${prefix}/tags/${from}`,
      // Kept literal: Astro dev encodes it, and scripts/apply-vercel-routes.ts
      // percent-encodes the deployed Location header.
      `${prefix}/tags/${to}/`,
    ])
  );
}

export const LEGACY_TAG_REDIRECTS: Record<string, string> = {
  ...toRedirects("", ZH_LEGACY_TAGS),
  ...toRedirects("/en", EN_LEGACY_TAGS),
};
