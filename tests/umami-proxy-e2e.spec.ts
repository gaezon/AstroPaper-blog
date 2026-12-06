import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { UMAMI } from "../src/config/umami";

type CapturedUpstreamRequest = {
  method: string | undefined;
  url: string | undefined;
  headers: http.IncomingHttpHeaders;
  body: Record<string, unknown>;
};

const SHARED_SECRET = "e2e-shared-secret";
const FIXTURE_PATH = resolve(
  process.cwd(),
  "tests/fixtures/umami-tracker-e.js"
);

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function isSecretValid(
  provided: string | string[] | undefined,
  expectedSecret: string
): boolean {
  if (typeof provided !== "string" || !provided.trim() || !expectedSecret) {
    return false;
  }

  return crypto.timingSafeEqual(
    sha256(provided.trim()),
    sha256(expectedSecret)
  );
}

async function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close(() => reject(new Error("Failed to allocate free port")));
        return;
      }

      const { port } = addr;
      server.close(err => {
        if (err) {
          reject(err);
        } else {
          resolvePort(port);
        }
      });
    });
  });
}

async function waitForServerReady(
  url: string,
  child: ChildProcess,
  stderrBuffer: string[]
): Promise<void> {
  const deadline = Date.now() + 45_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Astro dev server exited early with code ${child.exitCode}: ${stderrBuffer.join("")}`
      );
    }

    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // Server still starting up
    }

    await new Promise(r => setTimeout(r, 250));
  }

  throw new Error(
    `Timed out waiting for Astro server at ${url}: ${stderrBuffer.join("")}`
  );
}

test.describe("Umami first-party proxy E2E", () => {
  test.describe.configure({ mode: "serial" });

  let upstreamServer: http.Server;
  let upstreamPort = 0;
  let upstreamExpectedSecret = SHARED_SECRET;
  const capturedRequests: CapturedUpstreamRequest[] = [];

  let astroProcess: ChildProcess;
  let astroBaseUrl = "";
  let tmpXdgConfigDir = "";

  test.beforeAll(async () => {
    upstreamServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", chunk => chunks.push(chunk));
      req.on("end", () => {
        const rawBody = Buffer.concat(chunks).toString("utf8");
        if (
          !isSecretValid(
            req.headers["x-umami-proxy-secret"],
            upstreamExpectedSecret
          )
        ) {
          res.writeHead(403, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              error: { message: "Forbidden", code: "forbidden", status: 403 },
            })
          );
          return;
        }

        capturedRequests.push({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: JSON.parse(rawBody) as Record<string, unknown>,
        });

        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            cache: "e2e-cache-token-1",
            sessionId: "e2e-session",
            visitId: "e2e-visit",
          })
        );
      });
    });

    await new Promise<void>(resolveListen => {
      upstreamServer.listen(0, "127.0.0.1", () => resolveListen());
    });
    const upstreamAddr = upstreamServer.address();
    if (!upstreamAddr || typeof upstreamAddr === "string") {
      throw new Error("Failed to resolve upstream server port");
    }
    upstreamPort = upstreamAddr.port;

    const astroPort = await getFreePort();
    astroBaseUrl = `http://127.0.0.1:${astroPort}`;
    tmpXdgConfigDir = mkdtempSync(resolve(tmpdir(), "astro-umami-e2e-"));

    const astroBin = resolve(process.cwd(), "node_modules/.bin/astro");
    const stderrBuffer: string[] = [];

    astroProcess = spawn(
      astroBin,
      [
        "dev",
        "--ignore-lock",
        "--host",
        "127.0.0.1",
        "--port",
        String(astroPort),
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ASTRO_DEV_BACKGROUND: "0",
          ASTRO_TELEMETRY_DISABLED: "1",
          XDG_CONFIG_HOME: tmpXdgConfigDir,
          UMAMI_PROXY_SECRET: SHARED_SECRET,
          UMAMI_PROXY_UPSTREAM_URL: `http://127.0.0.1:${upstreamPort}/api/send`,
        },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );

    astroProcess.stderr?.on("data", chunk => {
      stderrBuffer.push(chunk.toString());
    });

    await waitForServerReady(`${astroBaseUrl}/`, astroProcess, stderrBuffer);
  });

  test.beforeEach(() => {
    upstreamExpectedSecret = SHARED_SECRET;
    capturedRequests.length = 0;
  });

  test.afterAll(async () => {
    if (astroProcess && astroProcess.exitCode === null) {
      astroProcess.kill("SIGTERM");
      await new Promise<void>(resolveExit => {
        const timer = setTimeout(() => {
          if (astroProcess.exitCode === null) {
            astroProcess.kill("SIGKILL");
          }
          resolveExit();
        }, 5_000);
        astroProcess.once("exit", () => {
          clearTimeout(timer);
          resolveExit();
        });
      });
    }

    if (upstreamServer) {
      await new Promise<void>(resolveClose =>
        upstreamServer.close(() => resolveClose())
      );
    }

    if (tmpXdgConfigDir) {
      rmSync(tmpXdgConfigDir, { recursive: true, force: true });
    }
  });

  test("delivers real compiled tracker pageview and cached custom event through /p/e.json with authenticated IP/geo headers", async ({
    browser,
  }) => {
    const trackerScript = readFileSync(FIXTURE_PATH, "utf8");

    const context = await browser.newContext({
      extraHTTPHeaders: {
        "x-real-ip": "203.0.113.77",
        "x-vercel-ip-country": "CN",
        "x-vercel-ip-country-region": "SH",
        "x-vercel-ip-city": "Shanghai",
        "x-umami-proxy-secret": "spoofed-secret",
        "x-umami-proxy-ip": "6.6.6.6",
        "x-umami-proxy-country": "XX",
        "x-umami-proxy-region": "YY",
        "x-umami-proxy-city": "SpoofCity",
      },
    });

    const page = await context.newPage();
    const browserRequests: { method: string; url: string }[] = [];

    page.on("request", req => {
      browserRequests.push({ method: req.method(), url: req.url() });
    });

    // Emulate only Vercel's static edge rewrite for GET /p/v.js; POST /p/e.json hits the live Astro route.
    await page.route("**/p/v.js", route =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        body: trackerScript,
      })
    );

    await page.goto(`${astroBaseUrl}/en/`, { waitUntil: "load" });

    const pageviewResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${astroBaseUrl}${UMAMI.collectProxyPath}` &&
        res.request().method() === "POST"
    );

    await page.evaluate(
      ({ trackerProxyPath, websiteId }) => {
        const script = document.createElement("script");
        script.defer = true;
        script.src = trackerProxyPath;
        script.dataset.websiteId = websiteId;
        script.dataset.domains = "127.0.0.1";
        script.dataset.excludeHash = "true";
        script.dataset.excludeSearch = "true";
        document.head.appendChild(script);
      },
      {
        trackerProxyPath: UMAMI.trackerProxyPath,
        websiteId: UMAMI.websiteId,
      }
    );

    const pageviewResponse = await pageviewResponsePromise;
    expect(pageviewResponse.status()).toBe(200);

    await expect
      .poll(() => capturedRequests.length, { timeout: 5_000 })
      .toBe(1);

    const firstUpstream = capturedRequests[0];
    expect(firstUpstream.method).toBe("POST");
    expect(firstUpstream.url).toBe("/api/send");
    expect(firstUpstream.headers["x-umami-proxy-secret"]).toBe(SHARED_SECRET);
    expect(firstUpstream.headers["x-umami-proxy-ip"]).toBe("203.0.113.77");
    expect(firstUpstream.headers["x-umami-proxy-country"]).toBe("CN");
    expect(firstUpstream.headers["x-umami-proxy-region"]).toBe("SH");
    expect(firstUpstream.headers["x-umami-proxy-city"]).toBe("Shanghai");
    expect(firstUpstream.headers["x-umami-website-id"]).toBe(UMAMI.websiteId);
    expect(firstUpstream.headers["x-umami-hostname"]).toBe("127.0.0.1");
    expect(firstUpstream.body).toMatchObject({
      type: "event",
      payload: {
        website: UMAMI.websiteId,
        hostname: "127.0.0.1",
      },
    });

    // Wait for the real tracker to parse `{ cache: "e2e-cache-token-1" }` from /p/e.json
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as Window & {
                umami?: { getSession?: () => { cache?: string } };
              }
            ).umami?.getSession?.().cache
        )
      )
      .toBe("e2e-cache-token-1");

    const customEventResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${astroBaseUrl}${UMAMI.collectProxyPath}` &&
        res.request().method() === "POST"
    );

    await page.evaluate(() => {
      (
        window as Window & {
          umami?: {
            track: (name: string, data: Record<string, number>) => void;
          };
        }
      ).umami?.track("e2e-custom", { step: 2 });
    });

    const customEventResponse = await customEventResponsePromise;
    expect(customEventResponse.status()).toBe(200);

    await expect
      .poll(() => capturedRequests.length, { timeout: 5_000 })
      .toBe(2);

    const secondUpstream = capturedRequests[1];
    expect(secondUpstream.headers["x-umami-cache"]).toBe("e2e-cache-token-1");
    expect(secondUpstream.body).toMatchObject({
      type: "event",
      payload: {
        website: UMAMI.websiteId,
        name: "e2e-custom",
        data: { step: 2 },
      },
    });

    expect(
      browserRequests.some(
        r => r.url.includes("umami.gaazeon.com") || r.url.includes("/api/send")
      )
    ).toBe(false);

    expect(
      browserRequests.filter(
        r =>
          r.method === "POST" &&
          r.url === `${astroBaseUrl}${UMAMI.collectProxyPath}`
      )
    ).toHaveLength(2);

    await context.close();
  });

  test("fails closed with 503 when UMAMI_PROXY_SECRET is missing on live Astro route", async ({
    request,
  }) => {
    const response = await request.post(UMAMI.collectProxyPath, {
      headers: {
        "content-type": "application/json",
      },
      data: {
        type: "event",
        payload: { website: UMAMI.websiteId, url: "/" },
      },
    });

    expect(response.status()).toBe(503);
    expect(response.headers()["cache-control"]).toBe("no-store");
  });

  test("rejects oversized payloads with 413 on live Astro route without hitting upstream", async () => {
    const oversizedPayload = JSON.stringify({
      type: "event",
      payload: {
        website: UMAMI.websiteId,
        url: "/",
        title: "x".repeat(70_000),
      },
    });

    const response = await fetch(`${astroBaseUrl}${UMAMI.collectProxyPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: oversizedPayload,
    });

    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(capturedRequests).toHaveLength(0);
  });

  test("propagates 403 fail-closed and records zero events when Umami rejects proxy secret", async () => {
    upstreamExpectedSecret = "different-upstream-secret";

    const response = await fetch(`${astroBaseUrl}${UMAMI.collectProxyPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        type: "event",
        payload: { website: UMAMI.websiteId, url: "/" },
      }),
    });

    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(capturedRequests).toHaveLength(0);
  });
});
