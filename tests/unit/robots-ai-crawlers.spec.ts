import { describe, expect, it } from "vitest";
import { GET } from "../../src/pages/robots.txt";

describe("robots.txt policy", () => {
  it("allows crawling across default and AI user-agents and advertises sitemap and llms discovery", async () => {
    const response = await GET({
      site: new URL("https://blog.gaazeon.com/"),
    } as unknown as Parameters<typeof GET>[0]);
    expect(response.status).toBe(200);

    const content = await response.text();
    expect(content).toContain("User-agent: *\nAllow: /");
    expect(content).not.toContain("Disallow:");

    const userAgents = Array.from(
      content.matchAll(/^User-agent:\s*(.+)$/gm),
      match => match[1].trim()
    );
    expect(userAgents).toContain("*");
    expect(userAgents.length).toBeGreaterThan(1);

    expect(content).toContain(
      "Sitemap: https://blog.gaazeon.com/sitemap-index.xml"
    );
    expect(content).toContain("# AI and agent discovery");
    expect(content).toContain("https://blog.gaazeon.com/llms.txt");
    expect(content).toContain("https://blog.gaazeon.com/llms-full.txt");
  });
});
