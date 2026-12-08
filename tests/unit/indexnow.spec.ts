import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "../../src/config/indexnow";
import {
  buildIndexNowPayload,
  extractUrlsFromSitemapXml,
} from "../../scripts/submit-indexnow";

describe("IndexNow configuration and submission helpers", () => {
  it("hosts a matching public key verification file", () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-f0-9]{32}$/);
    const keyFilePath = path.resolve("public", INDEXNOW_KEY_FILE);
    expect(fs.existsSync(keyFilePath)).toBe(true);
    expect(fs.readFileSync(keyFilePath, "utf-8").trim()).toBe(INDEXNOW_KEY);
  });

  it("extracts deduplicated URLs matching the target host", () => {
    const sampleXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<urlset>",
      "  <url><loc>https://blog.gaazeon.com/</loc></url>",
      "  <url><loc>https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/</loc></url>",
      "  <url><loc>https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/</loc></url>",
      "  <url><loc>https://blog.gaazeon.com/tags/a&amp;b/</loc></url>",
      "  <url><loc>https://other.example.com/ignored/</loc></url>",
      "</urlset>",
    ].join("\n");

    expect(extractUrlsFromSitemapXml(sampleXml, "blog.gaazeon.com")).toEqual([
      "https://blog.gaazeon.com/",
      "https://blog.gaazeon.com/posts/hoarder-app-replace-cubox/",
      "https://blog.gaazeon.com/tags/a&b/",
    ]);
  });

  it("builds a valid IndexNow payload", () => {
    const payload = buildIndexNowPayload({
      host: "blog.gaazeon.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://blog.gaazeon.com/${INDEXNOW_KEY_FILE}`,
      urlList: ["https://blog.gaazeon.com/"],
    });

    expect(payload).toEqual({
      host: "blog.gaazeon.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://blog.gaazeon.com/${INDEXNOW_KEY_FILE}`,
      urlList: ["https://blog.gaazeon.com/"],
    });
  });
});
