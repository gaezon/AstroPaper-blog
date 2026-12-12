/**
 * Lazy Twikoo comment loader. Triggers on button click or IntersectionObserver
 * proximity (with scroll fallback when IntersectionObserver is unavailable);
 * loads the bundled same-origin Twikoo script and inits Twikoo into #tcomment.
 */

type TwikooGlobal = {
  init: (config: Record<string, unknown>) => void | Promise<unknown>;
};

declare global {
  interface Window {
    twikoo?: TwikooGlobal;
  }
}

export {};

const COMMENT_ROOT_SELECTOR = "[data-comment-root='true']";

const activeCommentLoaders = new Set<() => void>();
let twikooStyle: HTMLStyleElement | null = null;
let twikooScriptPromise: Promise<TwikooGlobal> | null = null;

const ensureTwikooScript = (
  twikooScriptUrl: string | undefined
): Promise<TwikooGlobal> => {
  if (!twikooScriptUrl) {
    return Promise.reject(new Error("Missing Twikoo script URL"));
  }

  if (window.twikoo && typeof window.twikoo.init === "function") {
    return Promise.resolve(window.twikoo);
  }

  if (twikooScriptPromise) {
    return twikooScriptPromise;
  }

  twikooScriptPromise = new Promise((resolve, reject) => {
    document.querySelector('script[data-twikoo-script="true"]')?.remove();

    const script = document.createElement("script");
    script.src = twikooScriptUrl;
    script.async = true;
    script.dataset.twikooScript = "true";

    script.onload = () => {
      if (window.twikoo && typeof window.twikoo.init === "function") {
        // Twikoo injects its base CSS only when the script runs. Astro swaps
        // the head on navigation but keeps window.twikoo alive.
        twikooStyle = document.querySelector("style[data-twikoo]");
        resolve(window.twikoo);
      } else {
        script.remove();
        twikooScriptPromise = null;
        reject(new Error("Twikoo loaded but init is unavailable"));
      }
    };

    script.onerror = () => {
      script.remove();
      twikooScriptPromise = null;
      reject(new Error("Failed to load Twikoo script"));
    };

    document.body.appendChild(script);
  });

  return twikooScriptPromise;
};

const setupCommentLoader = (commentsContainer: Element) => {
  if (!(commentsContainer instanceof HTMLElement)) return;
  if (commentsContainer.dataset.commentLoaderBound === "true") return;

  commentsContainer.dataset.commentLoaderBound = "true";

  const langTag = commentsContainer.dataset.langTag || "zh-CN";
  const commentPath = commentsContainer.dataset.commentPath;
  const loadingMessage =
    commentsContainer.dataset.commentLoading || "Loading comments...";
  const prefetchDistance = Number(
    commentsContainer.dataset.twikooObserverOffset || 400
  );
  const loadErrorMessage =
    commentsContainer.dataset.commentError ||
    (langTag === "zh-CN"
      ? "评论系统加载失败，请稍后重试。"
      : "Failed to load the comment system. Please try again later.");

  const triggerUi = commentsContainer.querySelector(
    "[data-comment-trigger-ui]"
  );
  const loadButton = commentsContainer.querySelector(
    "[data-comment-load-trigger]"
  );

  let hasStarted = false;
  let isDisposed = false;
  let observer: IntersectionObserver | null = null;
  let cleanupFallbackListener: (() => void) | null = null;

  const showCommentLoadError = () => {
    commentsContainer.removeAttribute("aria-busy");
    commentsContainer.setAttribute("role", "status");
    commentsContainer.textContent = loadErrorMessage;
  };

  const showLoadingState = () => {
    commentsContainer.setAttribute("aria-busy", "true");
    if (triggerUi) {
      triggerUi.setAttribute("role", "status");
      triggerUi.textContent = loadingMessage;
    }
  };

  const cleanupTriggers = () => {
    observer?.disconnect();
    observer = null;
    cleanupFallbackListener?.();
    cleanupFallbackListener = null;
  };

  const startLoadingTwikoo = () => {
    if (hasStarted) return;

    hasStarted = true;
    cleanupTriggers();

    if (loadButton instanceof HTMLButtonElement) {
      loadButton.disabled = true;
    }

    showLoadingState();

    const twikooScriptUrl = commentsContainer.dataset.twikooSrc;
    const twikooPlaceholder = commentsContainer.dataset.twikooPlaceholder;

    ensureTwikooScript(twikooScriptUrl)
      .then(() => {
        if (isDisposed || !commentsContainer.isConnected) return;

        if (twikooStyle && !twikooStyle.isConnected) {
          document.head.appendChild(twikooStyle);
        }

        const twikooConfig: Record<string, unknown> = {
          envId: "https://comment.gaazeon.com/",
          el: `#${commentsContainer.id}`,
          lang: langTag,
          placeholder: twikooPlaceholder,
          ...(commentPath && { path: commentPath }),
        };

        const twikoo = window.twikoo;
        if (twikoo && typeof twikoo.init === "function") {
          Promise.resolve()
            .then(() => twikoo.init(twikooConfig))
            .then(() => {
              if (isDisposed || !commentsContainer.isConnected) return;
              triggerUi?.remove();
              commentsContainer.removeAttribute("role");
              commentsContainer.removeAttribute("aria-busy");
            })
            .catch(() => {
              if (isDisposed || !commentsContainer.isConnected) return;
              showCommentLoadError();
            });
        } else {
          showCommentLoadError();
        }
      })
      .catch(() => {
        if (isDisposed || !commentsContainer.isConnected) return;
        showCommentLoadError();
      });
  };

  const setupScrollFallbackTrigger = () => {
    let scrollRafId: number | null = null;

    const scheduleMaybeLoadByScroll = () => {
      if (scrollRafId !== null) return;
      scrollRafId = window.requestAnimationFrame(() => {
        scrollRafId = null;
        const distanceToViewport =
          commentsContainer.getBoundingClientRect().top - window.innerHeight;
        if (distanceToViewport <= prefetchDistance) {
          startLoadingTwikoo();
        }
      });
    };

    window.addEventListener("scroll", scheduleMaybeLoadByScroll, {
      passive: true,
    });
    window.addEventListener("resize", scheduleMaybeLoadByScroll, {
      passive: true,
    });
    scheduleMaybeLoadByScroll();

    cleanupFallbackListener = () => {
      window.removeEventListener("scroll", scheduleMaybeLoadByScroll);
      window.removeEventListener("resize", scheduleMaybeLoadByScroll);
      if (scrollRafId !== null) {
        window.cancelAnimationFrame(scrollRafId);
        scrollRafId = null;
      }
    };
  };

  const disposeCommentLoader = () => {
    if (isDisposed) return;

    isDisposed = true;
    cleanupTriggers();

    if (loadButton instanceof HTMLButtonElement) {
      loadButton.removeEventListener("click", startLoadingTwikoo);
    }

    delete commentsContainer.dataset.commentLoaderBound;
    activeCommentLoaders.delete(disposeCommentLoader);
  };

  activeCommentLoaders.add(disposeCommentLoader);

  if (loadButton instanceof HTMLButtonElement) {
    loadButton.addEventListener("click", startLoadingTwikoo, { once: true });
  }

  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          startLoadingTwikoo();
        }
      },
      {
        rootMargin: `0px 0px ${prefetchDistance}px 0px`,
        threshold: 0,
      }
    );

    observer.observe(commentsContainer);
  } else {
    setupScrollFallbackTrigger();
  }
};

const initCommentLoaders = () => {
  document.querySelectorAll(COMMENT_ROOT_SELECTOR).forEach(setupCommentLoader);
};

document.addEventListener("astro:before-swap", () => {
  for (const disposeLoader of Array.from(activeCommentLoaders)) {
    disposeLoader();
  }
  activeCommentLoaders.clear();
});

document.addEventListener("astro:page-load", initCommentLoaders);
initCommentLoaders();
