import type { Plugin } from "vite";
import { UMAMI } from "../config/umami";

// Keep preview counts stable across reloads without contacting Umami.
export function serveArticleViewsInDev(): Plugin {
  return {
    name: "gaazeon:article-views",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (
          req.method !== "GET" ||
          url.pathname !== UMAMI.articleViewsProxyPath
        ) {
          return next();
        }

        const path = url.searchParams.get("path") ?? "";
        let views = 0;
        for (const char of path) {
          views = (views * 31 + char.charCodeAt(0)) % 900;
        }

        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ views: 100 + views }));
      });
    },
  };
}
