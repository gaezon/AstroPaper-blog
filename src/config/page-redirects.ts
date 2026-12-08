// Permanent redirects for legacy policy URLs observed in production analytics.
export const LEGACY_PAGE_REDIRECTS: Record<string, string> = {
  "/privacy-policy": "/privacy/",
  "/en/privacy-policy": "/en/privacy/",
  "/cookie-policy": "/privacy/",
  "/en/cookie-policy": "/en/privacy/",
};
