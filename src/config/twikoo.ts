// The comment frontend comes from the exact-pinned `twikoo` npm package. Vite
// emits it as a content-hashed same-origin asset under /_astro/, so it is
// cached as immutable and needs no third-party CDN or SRI hash. Keep the
// package version compatible with the Twikoo backend at comment.gaazeon.com.
import twikooScriptUrl from "twikoo?url";

export const TWIKOO_SCRIPT_URL: string = twikooScriptUrl;
// Served from public/twikoo/owo.json. comment.gaazeon.com GET_CONFIG sets EMOTION_CDN to this path.
export const TWIKOO_EMOTION_CDN = "/twikoo/owo.json";
