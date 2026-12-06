import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const PRODUCTION_BLOG_WEBSITE_ID =
  "82ee4d3c-d021-4a8b-94b3-6ce6840b6416";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SMOKE_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

function assertCollectStatus(label, response) {
  if (response.status >= 300 && response.status < 400) {
    throw new Error(
      `${label}: unexpected redirect HTTP ${response.status} to ${response.headers.get("location") ?? "<missing>"}`
    );
  }

  if (response.status === 404) {
    throw new Error(`${label}: received HTTP 404 at /p/e.json`);
  }

  if (response.status === 503) {
    throw new Error(
      `${label}: received HTTP 503 (UMAMI_PROXY_SECRET is missing or empty on this Vercel deployment)`
    );
  }

  if (response.status === 403) {
    throw new Error(
      `${label}: received HTTP 403 (upstream Umami rejected x-umami-proxy-secret; check UMAMI_PROXY_SECRET matches across both Vercel projects)`
    );
  }

  if (response.status === 400) {
    throw new Error(
      `${label}: received HTTP 400 (check UMAMI_SMOKE_WEBSITE_ID exists in Umami and payload is valid)`
    );
  }

  if (response.status === 502) {
    throw new Error(
      `${label}: received HTTP 502 (upstream Umami /api/send unreachable or timed out)`
    );
  }

  if (response.status !== 200) {
    throw new Error(`${label}: expected HTTP 200, got ${response.status}`);
  }
}

async function parseCollectSuccess(label, response) {
  assertCollectStatus(label, response);

  const cacheControl = response.headers.get("cache-control") ?? "";
  if (!cacheControl.toLowerCase().includes("no-store")) {
    throw new Error(
      `${label}: expected Cache-Control to include 'no-store', got '${cacheControl || "<missing>"}'`
    );
  }

  const rawText = await response.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error(`${label}: upstream response is not valid JSON`);
  }

  if (!data || typeof data !== "object" || "beep" in data) {
    throw new Error(
      `${label}: upstream short-circuited as bot or returned unexpected payload`
    );
  }

  for (const field of ["cache", "sessionId", "visitId"]) {
    if (typeof data[field] !== "string" || data[field].trim().length === 0) {
      throw new Error(
        `${label}: expected non-empty string '${field}' in upstream response`
      );
    }
  }

  return data;
}

export async function runUmamiProxySmoke({
  previewUrl,
  smokeWebsiteId,
  hostname = undefined,
  fetchImpl = fetch,
}) {
  if (!previewUrl) {
    throw new Error("PREVIEW_URL is required");
  }

  const trimmedWebsiteId = smokeWebsiteId?.trim() ?? "";
  if (!UUID_PATTERN.test(trimmedWebsiteId)) {
    throw new Error(
      "UMAMI_SMOKE_WEBSITE_ID must be a valid Umami website UUID"
    );
  }

  if (trimmedWebsiteId.toLowerCase() === PRODUCTION_BLOG_WEBSITE_ID) {
    throw new Error(
      "UMAMI_SMOKE_WEBSITE_ID must be a dedicated test website UUID, not the production blog website ID"
    );
  }

  const baseUrl = previewUrl.endsWith("/") ? previewUrl : `${previewUrl}/`;
  const targetHostname = hostname?.trim() || new URL(baseUrl).hostname;
  const trackerUrl = new URL("p/v.js", baseUrl);
  const collectUrl = new URL("p/e.json", baseUrl);

  // 1. Verify same-origin tracker rewrite & built COLLECT_API_ENDPOINT=/e.json
  const trackerResponse = await fetchImpl(trackerUrl, { redirect: "manual" });
  const trackerContentType = trackerResponse.headers.get("content-type") ?? "";
  const trackerBody = await trackerResponse.text();

  if (trackerResponse.status !== 200) {
    throw new Error(
      `tracker script: expected HTTP 200, got ${trackerResponse.status}`
    );
  }

  if (
    !trackerContentType.includes("javascript") &&
    !trackerContentType.includes("ecmascript")
  ) {
    throw new Error(
      `tracker script: expected JavaScript content type, got ${trackerContentType}`
    );
  }

  if (!trackerBody.includes("/e.json")) {
    throw new Error(
      "tracker script: expected built COLLECT_API_ENDPOINT '/e.json' in /p/v.js (check Umami vercel.json buildCommand)"
    );
  }

  if (trackerBody.includes("/api/send")) {
    throw new Error(
      "tracker script: unexpected '/api/send' found in /p/v.js (Umami must be built with COLLECT_API_ENDPOINT=/e.json)"
    );
  }

  // 2. Verify /p/e.json is wired without trailing-slash redirect and is not fail-closed (503)
  const probeResponse = await fetchImpl(collectUrl, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "text/plain",
    },
    body: "not-json",
  });

  if (probeResponse.status >= 300 && probeResponse.status < 400) {
    throw new Error(
      `collect probe: unexpected redirect HTTP ${probeResponse.status} to ${probeResponse.headers.get("location") ?? "<missing>"}`
    );
  }

  if (probeResponse.status === 404) {
    throw new Error("collect probe: received HTTP 404 at /p/e.json");
  }

  if (probeResponse.status === 503) {
    throw new Error(
      "collect probe: received HTTP 503 (UMAMI_PROXY_SECRET is missing or empty on this Vercel deployment)"
    );
  }

  if (probeResponse.status !== 415) {
    throw new Error(
      `collect probe: expected HTTP 415 for text/plain probe, got ${probeResponse.status}`
    );
  }

  // 3. Verify real upstream collection, proxy secret auth, and session creation
  const firstResponse = await fetchImpl(collectUrl, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      "user-agent": SMOKE_USER_AGENT,
      "x-umami-website-id": trimmedWebsiteId,
      "x-umami-hostname": targetHostname,
    },
    body: JSON.stringify({
      type: "event",
      payload: {
        website: trimmedWebsiteId,
        hostname: targetHostname,
        url: "/__smoke/umami-proxy",
        title: "Umami Proxy Smoke Test",
        language: "en-US",
        screen: "1920x1080",
        name: "smoke-proxy-check",
      },
    }),
  });

  const first = await parseCollectSuccess("collect first event", firstResponse);

  // 4. Verify a follow-up request carrying x-umami-cache succeeds and keeps a consistent sessionId.
  // Note: Umami derives sessionId deterministically from (websiteId, ip, userAgent, salt),
  // so matching sessionId alone does not prove x-umami-cache was forwarded or honored upstream;
  // exact x-umami-cache header forwarding is verified by unit and Playwright E2E tests.
  const secondResponse = await fetchImpl(collectUrl, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      "user-agent": SMOKE_USER_AGENT,
      "x-umami-website-id": trimmedWebsiteId,
      "x-umami-hostname": targetHostname,
      "x-umami-cache": first.cache,
    },
    body: JSON.stringify({
      type: "event",
      payload: {
        website: trimmedWebsiteId,
        hostname: targetHostname,
        url: "/__smoke/umami-proxy",
        title: "Umami Proxy Smoke Test",
        language: "en-US",
        screen: "1920x1080",
        name: "smoke-proxy-check-followup",
      },
    }),
  });

  const second = await parseCollectSuccess(
    "collect follow-up event",
    secondResponse
  );

  if (second.sessionId !== first.sessionId) {
    throw new Error(
      "collect follow-up event: expected consistent sessionId across consecutive proxied requests"
    );
  }

  return {
    tracker: {
      url: trackerUrl.toString(),
      status: trackerResponse.status,
      contentType: trackerContentType,
      bytes: trackerBody.length,
    },
    collectProbe: {
      url: collectUrl.toString(),
      status: probeResponse.status,
    },
    upstreamCollect: {
      url: collectUrl.toString(),
      websiteId: trimmedWebsiteId,
      firstStatus: firstResponse.status,
      secondStatus: secondResponse.status,
      cacheTokenLength: first.cache.length,
      sessionConsistent: second.sessionId === first.sessionId,
      hasVisitId: Boolean(second.visitId),
    },
  };
}

async function main() {
  const previewUrl = process.env.PREVIEW_URL;
  const smokeWebsiteId = process.env.UMAMI_SMOKE_WEBSITE_ID;

  if (!previewUrl || !smokeWebsiteId) {
    process.stderr.write(
      "PREVIEW_URL and UMAMI_SMOKE_WEBSITE_ID (dedicated test website UUID) are required\n"
    );
    process.exit(1);
  }

  const summary = await runUmamiProxySmoke({
    previewUrl,
    smokeWebsiteId,
    hostname: process.env.UMAMI_SMOKE_HOSTNAME,
  });

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

const entryScriptPath = process.argv[1];
if (
  entryScriptPath &&
  import.meta.url === pathToFileURL(resolve(entryScriptPath)).href
) {
  await main();
}
