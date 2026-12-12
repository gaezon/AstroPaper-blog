import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSatori, mockLoadGoogleFonts } = vi.hoisted(() => ({
  mockSatori: vi.fn(),
  mockLoadGoogleFonts: vi.fn(),
}));

vi.mock("satori", () => ({
  default: mockSatori,
}));

vi.mock("../../src/utils/loadGoogleFont", () => ({
  default: mockLoadGoogleFonts,
  loadSerifFonts: vi.fn().mockResolvedValue([]),
}));

import renderSiteOg from "../../src/utils/og-templates/site";
import {
  DESCENDER_SAFE_LINE_HEIGHT,
  DESCENDER_SAFE_PADDING_BOTTOM,
} from "../../src/utils/og-templates/shared";

interface VNode {
  type?: string;
  props?: {
    style?: Record<string, unknown>;
    children?: unknown;
  };
}

function collectNodes(node: unknown, out: VNode[] = []): VNode[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) collectNodes(child, out);
    return out;
  }
  const vnode = node as VNode;
  if (vnode.type || vnode.props) {
    out.push(vnode);
  }
  if (vnode.props?.children !== undefined) {
    collectNodes(vnode.props.children, out);
  }
  return out;
}

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out);
    return out;
  }
  const vnode = node as VNode;
  if (vnode.props?.children !== undefined) {
    collectText(vnode.props.children, out);
  }
  return out;
}

describe("site OG template", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSatori.mockResolvedValue("<svg />");
  });

  it("renders title, description, hostname, and real shared frame/footer invariants", async () => {
    const fonts = [
      {
        name: "Mock Sans",
        data: new ArrayBuffer(8),
        weight: 400,
        style: "normal",
      },
    ];
    mockLoadGoogleFonts.mockResolvedValue(fonts);

    const result = await renderSiteOg({
      title: "AstroPaper",
      description: "Bilingual blog",
      website: "https://example.com/blog",
    });

    expect(result).toBe("<svg />");
    expect(mockLoadGoogleFonts).toHaveBeenCalledWith(
      "AstroPaperBilingual bloghttps://example.com/blog"
    );

    expect(mockSatori).toHaveBeenCalledTimes(1);
    const [tree, options] = mockSatori.mock.calls[0];

    expect(options).toEqual({
      width: 1200,
      height: 630,
      embedFont: true,
      fonts,
    });

    const texts = collectText(tree);
    expect(texts).toContain("AstroPaper");
    expect(texts).toContain("Bilingual blog");
    expect(texts).toContain("example.com");

    const nodes = collectNodes(tree);
    const artwork = nodes.find(n => n.type === "img");
    expect(artwork?.props).toMatchObject({
      src: expect.stringMatching(/^data:image\/png;base64,iVBOR/),
      width: 426,
      height: 426,
    });
    expect(
      nodes.find(n => n.props?.style?.fontFamily)?.props?.style?.fontFamily
    ).toContain("Newsreader");

    const footerHostnameSpan = nodes.find(
      n =>
        n.type === "span" &&
        Array.isArray(n.props?.children) &&
        n.props.children.includes("example.com")
    );
    expect(footerHostnameSpan?.props?.style).toMatchObject({
      lineHeight: DESCENDER_SAFE_LINE_HEIGHT,
      paddingBottom: DESCENDER_SAFE_PADDING_BOTTOM,
    });
  });

  it("throws for a non-absolute website URL before calling satori", async () => {
    await expect(
      renderSiteOg({
        title: "AstroPaper",
        description: "Bilingual blog",
        website: "example.com/blog",
      })
    ).rejects.toThrow("Invalid URL");

    expect(mockSatori).not.toHaveBeenCalled();
  });
});
