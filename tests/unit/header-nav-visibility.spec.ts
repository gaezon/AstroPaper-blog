import { afterEach, describe, expect, it } from "vitest";
import { isVisibleFocusable } from "../../src/scripts/header-nav";

describe("isVisibleFocusable checkVisibility fallback", () => {
  const originalWindow = globalThis.window;
  const originalHTMLElement = globalThis.HTMLElement;

  afterEach(() => {
    globalThis.window = originalWindow;
    globalThis.HTMLElement = originalHTMLElement;
  });

  function installFakeElementClass() {
    class FakeHTMLElement {
      private attrs = new Map<string, string>();
      private rectCount = 1;
      checkVisibility?: (opts: {
        checkOpacity: boolean;
        checkVisibilityCSS: boolean;
      }) => boolean;

      constructor(options?: {
        attrs?: Record<string, string>;
        rectCount?: number;
        checkVisibility?: (opts: {
          checkOpacity: boolean;
          checkVisibilityCSS: boolean;
        }) => boolean;
      }) {
        for (const [key, value] of Object.entries(options?.attrs ?? {})) {
          this.attrs.set(key, value);
        }
        this.rectCount = options?.rectCount ?? 1;
        this.checkVisibility = options?.checkVisibility;
      }

      hasAttribute(name: string) {
        return this.attrs.has(name);
      }

      getAttribute(name: string) {
        return this.attrs.get(name) ?? null;
      }

      getClientRects() {
        return Array.from({ length: this.rectCount });
      }
    }

    globalThis.HTMLElement = FakeHTMLElement as unknown as typeof HTMLElement;
    return FakeHTMLElement;
  }

  it("uses native checkVisibility when available", () => {
    const FakeHTMLElement = installFakeElementClass();
    const visibleEl = new FakeHTMLElement({
      checkVisibility: () => true,
    }) as unknown as Element;
    const hiddenEl = new FakeHTMLElement({
      checkVisibility: () => false,
    }) as unknown as Element;

    expect(isVisibleFocusable(visibleEl)).toBe(true);
    expect(isVisibleFocusable(hiddenEl)).toBe(false);
  });

  it("falls back to getComputedStyle and getClientRects when checkVisibility is missing", () => {
    const FakeHTMLElement = installFakeElementClass();
    let computedStyle = { display: "block", visibility: "visible" };
    globalThis.window = {
      getComputedStyle: () => computedStyle as CSSStyleDeclaration,
    } as unknown as Window & typeof globalThis;

    const visibleEl = new FakeHTMLElement({
      rectCount: 1,
    }) as unknown as Element;
    expect(isVisibleFocusable(visibleEl)).toBe(true);

    computedStyle = { display: "none", visibility: "visible" };
    expect(isVisibleFocusable(visibleEl)).toBe(false);

    computedStyle = { display: "block", visibility: "hidden" };
    expect(isVisibleFocusable(visibleEl)).toBe(false);

    computedStyle = { display: "block", visibility: "visible" };
    const zeroRectEl = new FakeHTMLElement({
      rectCount: 0,
    }) as unknown as Element;
    expect(isVisibleFocusable(zeroRectEl)).toBe(false);
  });

  it("rejects disabled or aria-hidden elements regardless of checkVisibility", () => {
    const FakeHTMLElement = installFakeElementClass();
    const disabledEl = new FakeHTMLElement({
      attrs: { disabled: "" },
      checkVisibility: () => true,
    }) as unknown as Element;
    const ariaHiddenEl = new FakeHTMLElement({
      attrs: { "aria-hidden": "true" },
      checkVisibility: () => true,
    }) as unknown as Element;

    expect(isVisibleFocusable(disabledEl)).toBe(false);
    expect(isVisibleFocusable(ariaHiddenEl)).toBe(false);
  });
});
