import { fileURLToPath } from "node:url";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import {
  MERMAID_CACHE_VERSION,
  type CachedMermaidEntry,
  type CachedMermaidVariant,
} from "./mermaid-cache";

const IDLE_CLOSE_MS = 1500;
const MERMAID_MIN_JS_PATH = fileURLToPath(
  import.meta.resolve("mermaid/dist/mermaid.min.js")
);

export interface MermaidRenderBatchOptions {
  lightConfig: Record<string, unknown>;
  darkConfig: Record<string, unknown>;
  launchOptions?: {
    executablePath?: string;
  };
}

interface PoolInstance {
  key: string;
  browser: Browser;
  context: BrowserContext;
  page: Page;
}

let poolPromise: Promise<PoolInstance> | null = null;
let poolKey: string | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let activeCount = 0;
let evalQueue: Promise<unknown> = Promise.resolve();
let signalHooksAttached = false;

function clearIdleTimer() {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleClose() {
  clearIdleTimer();
  if (activeCount > 0 || !poolPromise) return;

  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (activeCount === 0) {
      void closeMermaidBrowserPool();
    }
  }, IDLE_CLOSE_MS);
  idleTimer.unref();
}

function attachSignalHooks() {
  if (signalHooksAttached) return;
  signalHooksAttached = true;

  const cleanup = () => {
    void closeMermaidBrowserPool();
  };

  process.once("SIGINT", cleanup);
  process.once("SIGTERM", cleanup);
}

/**
 * Closes the shared Chromium browser instance, context, and pre-warmed page.
 */
export async function closeMermaidBrowserPool(): Promise<void> {
  clearIdleTimer();
  const pending = poolPromise;
  poolPromise = null;
  poolKey = null;
  if (!pending) return;

  try {
    const instance = await pending;
    await instance.page.close().catch(() => {});
    await instance.context.close().catch(() => {});
    await instance.browser.close().catch(() => {});
  } catch {
    // ignore close errors on already-terminated browser
  }
}

async function createPoolInstance(
  key: string,
  launchOptions?: { executablePath?: string }
): Promise<PoolInstance> {
  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({ bypassCSP: true });
  const page = await context.newPage();

  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'
  );
  await page.addScriptTag({ path: MERMAID_MIN_JS_PATH });

  browser.on("disconnected", () => {
    if (poolKey === key) {
      poolPromise = null;
      poolKey = null;
      clearIdleTimer();
    }
  });

  attachSignalHooks();
  return { key, browser, context, page };
}

async function acquirePage(launchOptions?: {
  executablePath?: string;
}): Promise<Page> {
  const nextKey = launchOptions?.executablePath ?? "";

  if (poolPromise && poolKey !== nextKey) {
    await closeMermaidBrowserPool();
  }

  if (!poolPromise) {
    poolKey = nextKey;
    poolPromise = createPoolInstance(nextKey, launchOptions).catch(error => {
      if (poolKey === nextKey) {
        poolPromise = null;
        poolKey = null;
      }
      throw error;
    });
  }

  const instance = await poolPromise;
  if (!instance.browser.isConnected() || instance.page.isClosed()) {
    await closeMermaidBrowserPool();
    poolKey = nextKey;
    poolPromise = createPoolInstance(nextKey, launchOptions);
    return (await poolPromise).page;
  }

  return instance.page;
}

interface EvaluatePayload {
  diagrams: string[];
  lightConfig: Record<string, unknown>;
  darkConfig: Record<string, unknown>;
}

const BROWSER_RENDER_SCRIPT = `async ({ diagrams, lightConfig, darkConfig }) => {
  const mermaidApi = globalThis.mermaid;
  if (!mermaidApi) {
    throw new Error("Mermaid runtime is not loaded in browser pool page.");
  }

  await Promise.all(Array.from(document.fonts, font => font.load()));

  const CONTAINER_ID = "__mermaid_pool_container__";
  let container = document.getElementById(CONTAINER_ID);
  if (!container) {
    container = document.createElement("div");
    container.id = CONTAINER_ID;
    container.ariaHidden = "true";
    container.style.position = "fixed";
    container.style.left = "-99999px";
    container.style.top = "0";
    container.style.visibility = "hidden";
    container.style.pointerEvents = "none";
    document.body.append(container);
  }

  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  const getAriaValue = (element, attribute) => {
    const value = element.getAttribute(attribute);
    if (!value) return undefined;

    let result = "";
    for (const id of value.split(/\\s+/)) {
      const node = element.getElementById(id);
      if (node && node.textContent) {
        result += node.textContent;
      }
    }
    return result || undefined;
  };

  const parseNumericDim = raw => {
    if (!raw) return 0;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };

  const renderVariant = async (diagram, id) => {
    try {
      const { svg } = await mermaidApi.render(id, diagram, container);
      const root = parser.parseFromString(svg, "text/html");
      const element = root.getElementsByTagName("svg")[0];
      if (!element) {
        throw new Error(\`Mermaid did not produce an <svg> for \${id}\`);
      }

      const viewBox = element.viewBox && element.viewBox.baseVal;
      const width =
        viewBox && viewBox.width > 0
          ? viewBox.width
          : parseNumericDim(element.getAttribute("width"));
      const height =
        viewBox && viewBox.height > 0
          ? viewBox.height
          : parseNumericDim(element.getAttribute("height"));

      const variant = {
        svg: serializer.serializeToString(element),
        width,
        height,
      };

      const description = getAriaValue(element, "aria-describedby");
      const title = getAriaValue(element, "aria-labelledby");
      if (description) variant.description = description;
      if (title) variant.title = title;

      return variant;
    } finally {
      container.replaceChildren();
      document.getElementById(\`d\${id}\`)?.remove();
    }
  };

  mermaidApi.initialize({
    startOnLoad: false,
    ...structuredClone(lightConfig),
  });
  const lightVariants = [];
  for (const diagram of diagrams) {
    lightVariants.push(await renderVariant(diagram, "mermaid-svg"));
  }

  mermaidApi.initialize({
    startOnLoad: false,
    ...structuredClone(darkConfig),
  });
  const darkVariants = [];
  for (const diagram of diagrams) {
    darkVariants.push(await renderVariant(diagram, "mermaid-dark-svg"));
  }

  return diagrams.map((_, index) => ({
    light: lightVariants[index],
    dark: darkVariants[index],
  }));
}`;

async function evaluateDiagramsInPage(
  page: Page,
  payload: EvaluatePayload
): Promise<Array<{ light: CachedMermaidVariant; dark: CachedMermaidVariant }>> {
  return page.evaluate(
    `(${BROWSER_RENDER_SCRIPT})(${JSON.stringify(payload)})`
  ) as Promise<
    Array<{ light: CachedMermaidVariant; dark: CachedMermaidVariant }>
  >;
}

/**
 * Renders a batch of Mermaid diagrams into both light and dark SVG variants
 * using a single persistent Chromium instance and pre-warmed page.
 */
export function renderMermaidBatch(
  diagrams: string[],
  options: MermaidRenderBatchOptions
): Promise<CachedMermaidEntry[]> {
  if (diagrams.length === 0) {
    return Promise.resolve([]);
  }

  const task = evalQueue.then(async () => {
    activeCount += 1;
    clearIdleTimer();
    try {
      const page = await acquirePage(options.launchOptions);
      const rendered = await evaluateDiagramsInPage(page, {
        diagrams,
        lightConfig: options.lightConfig,
        darkConfig: options.darkConfig,
      });

      return rendered.map(pair => ({
        version: MERMAID_CACHE_VERSION,
        light: pair.light,
        dark: pair.dark,
      }));
    } finally {
      activeCount -= 1;
      scheduleIdleClose();
    }
  });

  // Keep the shared queue alive even if a single batch rejects.
  evalQueue = task.catch(() => {});
  return task;
}
