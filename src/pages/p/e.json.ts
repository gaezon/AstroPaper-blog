import type { APIRoute } from "astro";
import { getSecret } from "astro:env/server";
import { forwardUmamiCollectRequest } from "@/utils/umami-proxy";

export const prerender = false;

export const POST: APIRoute = ({ request }) =>
  forwardUmamiCollectRequest(request, {
    proxySecret:
      getSecret("UMAMI_PROXY_SECRET") ?? process.env.UMAMI_PROXY_SECRET,
    requireProxySecret: true,
    upstreamUrl: import.meta.env.DEV
      ? process.env.UMAMI_PROXY_UPSTREAM_URL
      : undefined,
  });
