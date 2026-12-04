import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { SECURITY_HEADERS } from "../src/utils/http-headers";

type VercelRoute = {
  src?: string;
  dest?: string;
  status?: number;
  handle?: string;
  continue?: boolean;
  has?: Array<{
    type: "header";
    key: string;
    value?: string;
  }>;
  headers?: Record<string, string>;
};

type VercelConfig = {
  version: number;
  routes: VercelRoute[];
};

const CONFIG_PATH = ".vercel/output/config.json";

export const SECURITY_HEADERS_ROUTE = {
  src: "^/(.*)$",
  headers: SECURITY_HEADERS,
  continue: true,
} as const satisfies VercelRoute;

export const ARTICLE_VIEWS_REWRITE_ROUTE = {
  src: "^/api/article-views/$",
  dest: "https://umami.gaazeon.com/api/public/article-views",
  headers: {
    "CDN-Cache-Control": "public, max-age=1800, stale-while-revalidate=21600",
  },
} as const satisfies VercelRoute;

/**
 * HTML documents use trailing slashes. Keep browser Cache-Control at
 * max-age=0 without SWR so a deploy cannot strand clients on HTML that
 * points at replaced `/_astro/` hashes. Edge caches may still HIT/SWR.
 */
export const HTML_DOCUMENT_CACHE_ROUTE = {
  src: "^/(?!_astro/|_vercel/|api/|pagefind/)(?:[^.]*?/)*$",
  headers: {
    "Cache-Control": "public, max-age=0, must-revalidate",
    "CDN-Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400",
    "Vercel-CDN-Cache-Control":
      "public, s-maxage=600, stale-while-revalidate=86400",
  },
  continue: true,
} as const satisfies VercelRoute;

export const HTML_DOCUMENT_CACHE_PATH_PATTERN = new RegExp(
  HTML_DOCUMENT_CACHE_ROUTE.src
);

const SECURITY_HEADER_KEYS = new Set(
  Object.keys(SECURITY_HEADERS_ROUTE.headers).map(key => key.toLowerCase())
);

const SECURITY_ROUTE_ID_HEADERS = Object.fromEntries(
  Object.entries(SECURITY_HEADERS_ROUTE.headers).filter(
    ([key]) => key !== "Link"
  )
);

const DEFAULT_NOT_FOUND_ROUTE = {
  src: "^/.*$",
  dest: "/404.html",
  status: 404,
} as const;

export const LOCALIZED_NOT_FOUND_ROUTES = [
  {
    src: "^/en(?:/.*)?$",
    dest: "/en/404/index.html",
    status: 404,
  },
  DEFAULT_NOT_FOUND_ROUTE,
] as const satisfies readonly VercelRoute[];

const ENGLISH_NOT_FOUND_ROUTE = LOCALIZED_NOT_FOUND_ROUTES[0];

const hasSameHeaders = (
  routeHeaders: VercelRoute["headers"],
  expectedHeaders: Record<string, string>
) => {
  if (!routeHeaders) return false;

  const normalizedRouteHeaders = Object.fromEntries(
    Object.entries(routeHeaders).map(([key, value]) => [
      key.toLowerCase(),
      value,
    ])
  );

  return Object.entries(expectedHeaders).every(
    ([key, value]) => normalizedRouteHeaders[key.toLowerCase()] === value
  );
};

const hasSameRouteShape = (
  route: VercelRoute,
  expected: Partial<VercelRoute>
) =>
  Object.entries(expected).every(([key, value]) => {
    if (key === "headers") {
      return hasSameHeaders(route.headers, value as Record<string, string>);
    }

    return route[key as keyof VercelRoute] === value;
  });

const mergeSecurityHeadersRoute = (route?: VercelRoute): VercelRoute => {
  const extraHeaders = Object.fromEntries(
    Object.entries(route?.headers ?? {}).filter(
      ([key]) => !SECURITY_HEADER_KEYS.has(key.toLowerCase())
    )
  );

  return {
    ...SECURITY_HEADERS_ROUTE,
    headers: {
      ...extraHeaders,
      ...SECURITY_HEADERS_ROUTE.headers,
    },
  };
};

const isSecurityHeadersRoute = (route: VercelRoute) =>
  route.src === SECURITY_HEADERS_ROUTE.src &&
  route.continue === SECURITY_HEADERS_ROUTE.continue &&
  hasSameHeaders(route.headers, SECURITY_ROUTE_ID_HEADERS);

export function applyLocalized404Routes(config: VercelConfig): VercelConfig {
  const routes = config.routes.filter(
    route => !hasSameRouteShape(route, ENGLISH_NOT_FOUND_ROUTE)
  );

  const fallbackIndex = routes.findIndex(route =>
    hasSameRouteShape(route, DEFAULT_NOT_FOUND_ROUTE)
  );

  if (fallbackIndex === -1) {
    throw new Error("Could not find Vercel default 404 fallback route.");
  }

  routes.splice(fallbackIndex, 1, ...LOCALIZED_NOT_FOUND_ROUTES);

  return {
    ...config,
    routes,
  };
}

export function applySecurityHeaders(config: VercelConfig): VercelConfig {
  const existingSecurityHeadersRoute = config.routes.find(route =>
    isSecurityHeadersRoute(route)
  );
  const routes = config.routes.filter(route => !isSecurityHeadersRoute(route));

  return {
    ...config,
    routes: [
      mergeSecurityHeadersRoute(existingSecurityHeadersRoute),
      ...routes,
    ],
  };
}

const isAstroCacheRoute = (route: VercelRoute) =>
  typeof route.src === "string" &&
  route.src.startsWith("^/_astro/") &&
  route.continue === true &&
  !!route.headers &&
  Object.keys(route.headers).some(key => key.toLowerCase() === "cache-control");

/**
 * The Astro Vercel adapter emits its immutable cache-control route for
 * hashed /_astro/ assets after the `handle: "filesystem"` marker. Routes in
 * that phase only run when the filesystem does NOT match, so the header never
 * applies to the very files it targets (production serves them with Vercel's
 * default max-age=0). Hoist the route into the main phase, where header
 * routes with `continue: true` apply before filesystem serving.
 */
export function hoistAstroCacheRoute(config: VercelConfig): VercelConfig {
  const cacheRouteIndex = config.routes.findIndex(isAstroCacheRoute);
  const filesystemIndex = config.routes.findIndex(
    route => route.handle === "filesystem"
  );

  if (
    cacheRouteIndex === -1 ||
    filesystemIndex === -1 ||
    cacheRouteIndex < filesystemIndex
  ) {
    return config;
  }

  const routes = [...config.routes];
  const [cacheRoute] = routes.splice(cacheRouteIndex, 1);
  routes.splice(filesystemIndex, 0, cacheRoute);

  return {
    ...config,
    routes,
  };
}

export function applyArticleViewsRewrite(config: VercelConfig): VercelConfig {
  const routes = config.routes.filter(
    route => !hasSameRouteShape(route, ARTICLE_VIEWS_REWRITE_ROUTE)
  );
  const filesystemIndex = routes.findIndex(
    route => route.handle === "filesystem"
  );

  if (filesystemIndex === -1) {
    throw new Error("Could not find Vercel filesystem route.");
  }

  routes.splice(filesystemIndex, 0, ARTICLE_VIEWS_REWRITE_ROUTE);

  return {
    ...config,
    routes,
  };
}

export function applyHtmlDocumentCache(config: VercelConfig): VercelConfig {
  const routes = config.routes.filter(
    route => !hasSameRouteShape(route, HTML_DOCUMENT_CACHE_ROUTE)
  );
  const filesystemIndex = routes.findIndex(
    route => route.handle === "filesystem"
  );

  if (filesystemIndex === -1) {
    throw new Error("Could not find Vercel filesystem route.");
  }

  routes.splice(filesystemIndex, 0, HTML_DOCUMENT_CACHE_ROUTE);

  return {
    ...config,
    routes,
  };
}

const NON_ASCII = /[^\x00-\x7F]/;
const NON_ASCII_RUN = /[^\x00-\x7F]+/g;
const DUAL_FORM_SRC_PREFIX = "^(?:";

/**
 * Astro's Vercel adapter copies `redirects` keys and targets verbatim, so a
 * redirect such as a retired Chinese tag page carries literal UTF-8 in both
 * its source pattern and its Location header. Accept the source in literal and
 * percent-encoded form (browsers send the latter), and percent-encode the
 * target so the Location header stays ASCII. Safe to run repeatedly.
 */
export function encodeNonAsciiRedirects(config: VercelConfig): VercelConfig {
  const routes = config.routes.map(route => {
    const location = route.headers?.Location;
    const isRedirect =
      location !== undefined &&
      route.status !== undefined &&
      route.status >= 300 &&
      route.status < 400;

    if (!isRedirect) {
      return route;
    }

    let next = route;

    if (NON_ASCII.test(location)) {
      next = {
        ...next,
        headers: { ...next.headers, Location: encodeURI(location) },
      };
    }

    const { src } = route;
    if (
      src &&
      NON_ASCII.test(src) &&
      src.startsWith("^") &&
      src.endsWith("$") &&
      !src.startsWith(DUAL_FORM_SRC_PREFIX)
    ) {
      const pattern = src.slice(1, -1);
      const encoded = pattern.replace(NON_ASCII_RUN, run =>
        encodeURIComponent(run)
      );
      next = { ...next, src: `${DUAL_FORM_SRC_PREFIX}${pattern}|${encoded})$` };
    }

    return next;
  });

  return {
    ...config,
    routes,
  };
}

export function applyVercelRoutesConfig(config: VercelConfig): VercelConfig {
  const steps = [
    applySecurityHeaders,
    hoistAstroCacheRoute,
    applyHtmlDocumentCache,
    applyArticleViewsRewrite,
    applyLocalized404Routes,
    encodeNonAsciiRedirects,
  ];

  return steps.reduce((cfg, step) => step(cfg), config);
}

async function main() {
  const rawConfig = await readFile(CONFIG_PATH, "utf8");
  const currentConfig = JSON.parse(rawConfig) as VercelConfig;
  const nextConfig = applyVercelRoutesConfig(currentConfig);
  const formattedConfig = `${JSON.stringify(nextConfig, null, 2)}\n`;

  if (rawConfig === formattedConfig) {
    console.log("Vercel routes config already applied.");
    return;
  }

  await writeFile(CONFIG_PATH, formattedConfig, "utf8");
  console.log("Applied Vercel routes config to .vercel/output.");
}

const entryScriptPath = process.argv[1];

if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(resolve(entryScriptPath)).href
) {
  await main();
}
