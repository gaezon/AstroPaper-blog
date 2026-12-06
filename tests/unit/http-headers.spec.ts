import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY } from "../../src/utils/http-headers";

const connectSrc = CONTENT_SECURITY_POLICY.split("; ").find(directive =>
  directive.startsWith("connect-src ")
);

describe("CONTENT_SECURITY_POLICY", () => {
  it("keeps connect-src as an explicit allowlist without the OwO catalog host", () => {
    expect(connectSrc).toBeDefined();

    const sources = connectSrc?.split(/\s+/).slice(1) ?? [];

    expect(sources).toContain("https://comment.gaazeon.com");
    expect(sources).not.toContain("https://owo.imaegoo.com");
    expect(sources).not.toContain("https:");
  });

  it("does not allow third-party script or style CDNs now that Twikoo is bundled", () => {
    for (const name of ["script-src", "style-src"]) {
      const directive = CONTENT_SECURITY_POLICY.split("; ").find(d =>
        d.startsWith(`${name} `)
      );
      expect(directive).toBeDefined();
      expect(directive).not.toContain("cdn.jsdelivr.net");
    }
  });

  it("does not expose umami.gaazeon.com in script-src or connect-src", () => {
    for (const name of ["script-src", "connect-src"]) {
      const directive = CONTENT_SECURITY_POLICY.split("; ").find(d =>
        d.startsWith(`${name} `)
      );
      expect(directive).toBeDefined();
      expect(directive).not.toContain("umami.gaazeon.com");
    }
  });
});
