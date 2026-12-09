// Permanent redirects for legacy policy and retired route URLs observed in analytics/search indexes.
export const LEGACY_PAGE_REDIRECTS: Record<string, string> = {
  "/privacy-policy": "/privacy/",
  "/en/privacy-policy": "/en/privacy/",
  "/cookie-policy": "/privacy/",
  "/en/cookie-policy": "/en/privacy/",
  "/en/posts/tailscale-site-to-site-异地组网":
    "/en/posts/tailscale-site-to-site-openwrt-p2p/",
  "/en/posts/upgrade-astropaper-git": "/posts/upgrade-astropaper-git/",
};
