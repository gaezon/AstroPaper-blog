import { UMAMI } from "../config/umami";

export const MAX_UMAMI_COLLECT_BODY_BYTES = 65_536;
export const DEFAULT_UMAMI_PROXY_TIMEOUT_MS = 8_000;

export const UMAMI_PROXY_SECRET_HEADER = "x-umami-proxy-secret";
export const UMAMI_PROXY_IP_HEADER = "x-umami-proxy-ip";
export const UMAMI_PROXY_COUNTRY_HEADER = "x-umami-proxy-country";
export const UMAMI_PROXY_REGION_HEADER = "x-umami-proxy-region";
export const UMAMI_PROXY_CITY_HEADER = "x-umami-proxy-city";

const FORWARDED_REQUEST_HEADERS = [
  "user-agent",
  "accept-language",
  "x-umami-website-id",
  "x-umami-hostname",
  "x-umami-cache",
] as const;

const GEO_HEADER_MAP = [
  ["x-vercel-ip-country", UMAMI_PROXY_COUNTRY_HEADER],
  ["x-vercel-ip-country-region", UMAMI_PROXY_REGION_HEADER],
  ["x-vercel-ip-city", UMAMI_PROXY_CITY_HEADER],
] as const;

const NO_STORE_HEADER = "no-store";
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

export type ForwardUmamiCollectOptions = {
  proxySecret?: string;
  requireProxySecret?: boolean;
  fetchImpl?: typeof fetch;
  upstreamUrl?: string;
  timeoutMs?: number;
};

type BodyReadResult =
  { ok: true; body: string } | { ok: false; response: Response };

function errorJsonResponse(status: number, error: string): Response {
  return Response.json(
    { error },
    {
      status,
      headers: {
        "Cache-Control": NO_STORE_HEADER,
      },
    }
  );
}

function extractFirstHopIp(headers: Headers): string | null {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = headers.get("x-forwarded-for");
  if (!forwardedFor) {
    return null;
  }

  const firstIp = forwardedFor.split(",")[0]?.trim();
  return firstIp || null;
}

async function readRequestBodyWithLimit(
  request: Request,
  maxBytes: number
): Promise<BodyReadResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const trimmed = contentLengthHeader.trim();
    if (!/^\d+$/.test(trimmed)) {
      return {
        ok: false,
        response: errorJsonResponse(400, "Invalid Content-Length header"),
      };
    }

    if (Number(trimmed) > maxBytes) {
      return {
        ok: false,
        response: errorJsonResponse(413, "Payload Too Large"),
      };
    }
  }

  if (request.body === null) {
    return {
      ok: false,
      response: errorJsonResponse(400, "Empty request body"),
    };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      let readResult: ReadableStreamReadResult<Uint8Array>;
      try {
        readResult = await reader.read();
      } catch {
        await reader.cancel("Read error").catch(() => undefined);
        return {
          ok: false,
          response: errorJsonResponse(400, "Failed to read request body"),
        };
      }

      if (readResult.done) {
        break;
      }

      const chunk = readResult.value;
      totalBytes += chunk.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel("Payload Too Large").catch(() => undefined);
        return {
          ok: false,
          response: errorJsonResponse(413, "Payload Too Large"),
        };
      }

      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    return {
      ok: false,
      response: errorJsonResponse(400, "Empty request body"),
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: string;
  try {
    body = utf8Decoder.decode(combined);
  } catch {
    return {
      ok: false,
      response: errorJsonResponse(400, "Invalid UTF-8 request body"),
    };
  }

  if (body.trim().length === 0) {
    return {
      ok: false,
      response: errorJsonResponse(400, "Empty request body"),
    };
  }

  try {
    JSON.parse(body);
  } catch {
    return {
      ok: false,
      response: errorJsonResponse(400, "Invalid JSON payload"),
    };
  }

  return { ok: true, body };
}

/**
 * Forward same-origin Umami collection payloads to the upstream Umami `/api/send`
 * endpoint while attaching authenticated first-hop IP and Vercel geo headers.
 */
export async function forwardUmamiCollectRequest(
  request: Request,
  options: ForwardUmamiCollectOptions = {}
): Promise<Response> {
  const secret = options.proxySecret?.trim();
  const requireProxySecret = options.requireProxySecret ?? true;

  if (requireProxySecret && !secret) {
    return errorJsonResponse(503, "Analytics proxy misconfigured");
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return errorJsonResponse(415, "Unsupported Media Type");
  }

  const bodyResult = await readRequestBodyWithLimit(
    request,
    MAX_UMAMI_COLLECT_BODY_BYTES
  );
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const upstreamHeaders = new Headers({
    "content-type": "application/json",
  });

  for (const headerName of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(headerName)?.trim();
    if (value) {
      upstreamHeaders.set(headerName, value);
    }
  }

  if (secret) {
    upstreamHeaders.set(UMAMI_PROXY_SECRET_HEADER, secret);

    const clientIp = extractFirstHopIp(request.headers);
    if (clientIp) {
      upstreamHeaders.set(UMAMI_PROXY_IP_HEADER, clientIp);
    }

    for (const [sourceHeader, targetHeader] of GEO_HEADER_MAP) {
      const value = request.headers.get(sourceHeader)?.trim();
      if (value) {
        upstreamHeaders.set(targetHeader, value);
      }
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const upstreamUrl =
    options.upstreamUrl ?? `${UMAMI.origin}${UMAMI.collectUpstreamPath}`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_UMAMI_PROXY_TIMEOUT_MS;

  try {
    const upstreamResponse = await fetchImpl(upstreamUrl, {
      method: "POST",
      headers: upstreamHeaders,
      body: bodyResult.body,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const responseBody = await upstreamResponse.text();
    const responseContentType =
      upstreamResponse.headers.get("content-type") ?? "application/json";

    return new Response(responseBody, {
      status: upstreamResponse.status,
      headers: {
        "Content-Type": responseContentType,
        "Cache-Control": NO_STORE_HEADER,
      },
    });
  } catch {
    return errorJsonResponse(502, "Bad Gateway");
  }
}
