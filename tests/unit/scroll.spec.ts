import { describe, it, expect, vi } from "vitest";
import {
  createThrottledScrollListener,
  subscribeToPageScroll,
} from "../../src/utils/scroll";

describe("scroll utilities (unit tests)", () => {
  type GlobalWindow = Window & typeof globalThis;
  const globalWithDom = globalThis as unknown as {
    window?: GlobalWindow;
    document?: Document;
  };

  describe("createThrottledScrollListener", () => {
    it("should throttle scroll events via requestAnimationFrame", () => {
      const originalWindow = globalWithDom.window;
      const rafCallbacks: Array<() => void> = [];
      globalWithDom.window = {
        requestAnimationFrame: (cb: () => void) => {
          rafCallbacks.push(cb);
          return 1;
        },
      } as unknown as GlobalWindow;

      try {
        let callCount = 0;
        const handler = () => {
          callCount += 1;
        };

        const addEventListener = vi.fn();
        const removeEventListener = vi.fn();
        const target = {
          addEventListener,
          removeEventListener,
        } as unknown as EventTarget;

        const cleanup = createThrottledScrollListener(target, handler);

        const registeredHandler = addEventListener.mock.calls[0]?.[1] as
          (() => void) | undefined;

        if (!registeredHandler) {
          throw new Error("Expected scroll handler to be registered.");
        }

        registeredHandler();
        registeredHandler();
        expect(callCount).toBe(0);

        rafCallbacks.forEach(cb => cb());
        expect(callCount).toBe(1);

        cleanup();
        expect(removeEventListener).toHaveBeenCalledWith(
          "scroll",
          registeredHandler,
          { passive: true }
        );
      } finally {
        globalWithDom.window = originalWindow;
      }
    });

    it("should default to passive scroll listeners", () => {
      const originalWindow = globalWithDom.window;
      globalWithDom.window = {
        requestAnimationFrame: (cb: FrameRequestCallback) => {
          cb(0);
          return 1;
        },
      } as unknown as GlobalWindow;

      try {
        let capturedOptions: AddEventListenerOptions | undefined;
        const target = {
          addEventListener: (
            ...args: Parameters<EventTarget["addEventListener"]>
          ) => {
            capturedOptions = args[2] as AddEventListenerOptions | undefined;
          },
          removeEventListener: vi.fn(),
        } as unknown as EventTarget;

        createThrottledScrollListener(target, () => {});

        expect(capturedOptions).toEqual({ passive: true });
      } finally {
        globalWithDom.window = originalWindow;
      }
    });
  });

  describe("subscribeToPageScroll", () => {
    function installDomStub() {
      const originalWindow = globalWithDom.window;
      const originalDocument = globalWithDom.document;
      let rafQueue: Array<() => void> = [];
      const listeners = new Map<string, Set<EventListener>>();

      const addEventListener = vi.fn(
        (type: string, listener: EventListener) => {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type)!.add(listener);
        }
      );
      const removeEventListener = vi.fn(
        (type: string, listener: EventListener) => {
          listeners.get(type)?.delete(listener);
        }
      );

      globalWithDom.window = {
        requestAnimationFrame: (cb: () => void) => {
          rafQueue.push(cb);
          return rafQueue.length;
        },
      } as unknown as GlobalWindow;
      globalWithDom.document = {
        addEventListener,
        removeEventListener,
      } as unknown as Document;

      return {
        addEventListener,
        removeEventListener,
        triggerScroll() {
          for (const listener of listeners.get("scroll") ?? []) {
            listener(new Event("scroll"));
          }
        },
        flushRaf() {
          const callbacks = rafQueue;
          rafQueue = [];
          for (const cb of callbacks) cb();
        },
        restore() {
          globalWithDom.window = originalWindow;
          globalWithDom.document = originalDocument;
        },
      };
    }

    it("lazily shares a single passive document listener and detaches when the last subscriber unsubscribes", () => {
      const dom = installDomStub();
      const cleanups: Array<() => void> = [];

      try {
        const subA = vi.fn();
        const subB = vi.fn();

        cleanups.push(subscribeToPageScroll(subA));
        cleanups.push(subscribeToPageScroll(subB));

        expect(dom.addEventListener).toHaveBeenCalledTimes(1);
        expect(dom.addEventListener).toHaveBeenCalledWith(
          "scroll",
          expect.any(Function),
          { passive: true }
        );

        dom.triggerScroll();
        dom.triggerScroll();
        expect(subA).not.toHaveBeenCalled();
        dom.flushRaf();
        expect(subA).toHaveBeenCalledTimes(1);
        expect(subB).toHaveBeenCalledTimes(1);

        // Unsubscribing one keeps shared listener active for remaining subscriber
        cleanups[0]();
        cleanups[0](); // idempotent repeat cleanup
        expect(dom.removeEventListener).not.toHaveBeenCalled();

        dom.triggerScroll();
        dom.flushRaf();
        expect(subA).toHaveBeenCalledTimes(1);
        expect(subB).toHaveBeenCalledTimes(2);

        // Unsubscribing the last subscriber removes the document listener
        cleanups[1]();
        expect(dom.removeEventListener).toHaveBeenCalledTimes(1);

        // Re-subscribing attaches a fresh listener cleanly
        const subC = vi.fn();
        cleanups.push(subscribeToPageScroll(subC));
        expect(dom.addEventListener).toHaveBeenCalledTimes(2);
        dom.triggerScroll();
        dom.flushRaf();
        expect(subC).toHaveBeenCalledTimes(1);
      } finally {
        for (const cleanup of cleanups) cleanup();
        dom.restore();
      }
    });
  });
});
