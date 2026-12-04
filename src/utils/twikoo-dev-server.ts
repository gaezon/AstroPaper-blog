import { createReadStream } from "node:fs";
import { createRequire } from "node:module";
import type { Plugin } from "vite";

const TWIKOO_DEV_PATH = /\/twikoo\/dist\/twikoo\.min\.js(?:\?.*)?$/;

/**
 * Serve the bundled Twikoo script byte-for-byte during `astro dev`.
 *
 * Production emits `twikoo?url` as an untouched hashed asset, but the dev
 * server would run the same file through Vite's module transform. Twikoo is a
 * classic script that contains a dynamic `import()`, so Vite prepends an ESM
 * import and the browser rejects it with "Cannot use import statement outside
 * a module". Registering the middleware directly in `configureServer` places it
 * ahead of Vite's transform middleware.
 */
export function serveTwikooRawInDev(): Plugin {
  const scriptPath = createRequire(import.meta.url).resolve("twikoo");

  return {
    name: "gaazeon:serve-twikoo-raw",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !TWIKOO_DEV_PATH.test(req.url)) {
          next();
          return;
        }

        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        createReadStream(scriptPath).on("error", next).pipe(res);
      });
    },
  };
}
