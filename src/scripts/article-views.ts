const sessionViewsCache = new Map<string, number>();

let abortController: AbortController | null = null;
let observer: IntersectionObserver | null = null;
let currentPageRoot: HTMLElement | null = null;

function isValidViews(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function renderArticleViews(root: HTMLElement, views: number) {
  const value = root.querySelector<HTMLElement>("[data-article-views-value]");
  if (!value) return;

  value.textContent = new Intl.NumberFormat(root.dataset.locale).format(views);
  root.classList.remove("invisible");
  root.setAttribute("aria-busy", "false");
}

function markArticleViewsUnavailable(root: HTMLElement) {
  root.classList.add("invisible");
  root.setAttribute("aria-busy", "false");
}

function requestViews(
  requestUrl: string,
  signal: AbortSignal,
  requests: Map<string, Promise<number>>
): Promise<number> {
  const pendingRequest = requests.get(requestUrl);
  if (pendingRequest) return pendingRequest;

  const request = fetch(requestUrl, {
    credentials: "omit",
    signal,
  }).then(async response => {
    if (!response.ok) throw new Error("Unable to load article views");

    const data: unknown = await response.json();
    const views =
      data && typeof data === "object" && "views" in data
        ? (data as { views?: unknown }).views
        : undefined;

    if (!isValidViews(views)) {
      throw new Error("Invalid article views response");
    }

    return views;
  });

  requests.set(requestUrl, request);
  return request;
}

async function loadArticleViews(
  root: HTMLElement,
  signal: AbortSignal,
  requests: Map<string, Promise<number>>
) {
  if (root.dataset.articleViewsFetchStarted === "true") return;
  const requestUrl = root.dataset.requestUrl;

  if (!requestUrl) {
    markArticleViewsUnavailable(root);
    return;
  }

  root.dataset.articleViewsFetchStarted = "true";
  const cachedViews = sessionViewsCache.get(requestUrl);
  if (cachedViews !== undefined) renderArticleViews(root, cachedViews);
  root.setAttribute("aria-busy", "true");

  try {
    const views = await requestViews(requestUrl, signal, requests);
    sessionViewsCache.set(requestUrl, views);
    renderArticleViews(root, views);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      if (cachedViews === undefined) {
        markArticleViewsUnavailable(root);
      } else {
        root.setAttribute("aria-busy", "false");
      }
    }
  }
}

function cleanupArticleViews() {
  abortController?.abort();
  observer?.disconnect();
  abortController = null;
  observer = null;
  currentPageRoot = null;
}

function loadArticleViewsForPage() {
  const roots = Array.from(
    document.querySelectorAll<HTMLElement>("[data-article-views]")
  );
  const pageRoot = roots[0] ?? null;

  if (!pageRoot) {
    cleanupArticleViews();
    return;
  }
  if (currentPageRoot === pageRoot) return;

  cleanupArticleViews();
  currentPageRoot = pageRoot;

  const controller = new AbortController();
  const requests = new Map<string, Promise<number>>();
  abortController = controller;

  const startLoading = (root: HTMLElement) => {
    observer?.unobserve(root);
    void loadArticleViews(root, controller.signal, requests);
  };

  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            startLoading(entry.target as HTMLElement);
          }
        }
      },
      { rootMargin: "0px" }
    );
  }

  const listViewsIdleTimeoutMs = 1500;
  const scheduleOnIdle = (callback: () => void) => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(callback, { timeout: listViewsIdleTimeoutMs });
      return;
    }

    // Safari lacks requestIdleCallback; keep the 1500ms timeout so list fetches
    // do not race first paint (tested by tests/article-views.spec.ts).
    window.setTimeout(callback, listViewsIdleTimeoutMs);
  };

  for (const root of roots) {
    const requestUrl = root.dataset.requestUrl;
    if (requestUrl) {
      const cachedViews = sessionViewsCache.get(requestUrl);
      if (cachedViews !== undefined) renderArticleViews(root, cachedViews);
    }

    if (root.dataset.loading === "visible" && observer) {
      scheduleOnIdle(() => {
        if (controller.signal.aborted || !root.isConnected) return;
        observer?.observe(root);
      });
    } else {
      startLoading(root);
    }
  }
}

document.addEventListener("astro:page-load", loadArticleViewsForPage);
document.addEventListener("astro:before-swap", cleanupArticleViews);
loadArticleViewsForPage();
