/**
 * Client-side Mermaid fallback renderer.
 *
 * Build-time Mermaid rendering only runs in GitHub Actions, so everywhere else
 * raw ```mermaid code blocks survive into the HTML. This script renders those
 * blocks in the browser with the exact same theme variables as the build-time
 * pipeline, backed by a two-tier (memory + localStorage) SVG cache and idle
 * opposite-theme pre-warming.
 *
 * Layout.astro only renders this <script> tag when the fallback is enabled
 * (!GITHUB_ACTIONS), so CI-built pages never load any Mermaid JavaScript.
 */
import {
  MermaidClientCache,
  stampCachedSvg,
  type MermaidTheme,
} from "@/utils/mermaid-client-cache";
import { createMermaidConfig } from "@/utils/mermaidTheme";

type Theme = MermaidTheme;
type MermaidModule = typeof import("mermaid").default;

const CONTAINER_CLASS = "mermaid-dev-preview";
const SOURCE_ATTR = "data-mermaid-source";
const THEME_ATTR = "data-mermaid-theme";

const clientCache = new MermaidClientCache();

let mermaidModule: MermaidModule | null = null;
let initializedTheme: Theme | null = null;
/** Theme of the last render that finished cleanly for the whole page. */
let activeTheme: Theme | null = null;
/** Theme requested by the latest page load or toggle. */
let requestedTheme: Theme | null = null;
let pageGeneration = 0;
let renderSeq = 0;
let isRendering = false;
let renderChain: Promise<void> = Promise.resolve();
let idlePrewarmHandle: { kind: "idle" | "timeout"; id: number } | null = null;

function getCurrentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

function getOppositeTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

async function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidModule) {
    mermaidModule = (await import("mermaid")).default;
  }
  return mermaidModule;
}

function ensureMermaidTheme(mermaid: MermaidModule, theme: Theme) {
  if (initializedTheme === theme) return;
  mermaid.initialize({
    startOnLoad: false,
    ...createMermaidConfig(theme),
  });
  initializedTheme = theme;
}

function cancelIdlePrewarm() {
  if (!idlePrewarmHandle) return;
  if (
    idlePrewarmHandle.kind === "idle" &&
    typeof window.cancelIdleCallback === "function"
  ) {
    window.cancelIdleCallback(idlePrewarmHandle.id);
  } else {
    window.clearTimeout(idlePrewarmHandle.id);
  }
  idlePrewarmHandle = null;
}

function yieldFrame(): Promise<void> {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

/**
 * Wrap raw mermaid code blocks without removing them.
 * The original <pre> stays visible until rendering succeeds or errors.
 */
function collectContainers(): HTMLElement[] {
  const codes = document.querySelectorAll<HTMLElement>(
    'pre > code.language-mermaid, pre[data-language="mermaid"] > code'
  );

  for (const code of codes) {
    const pre = code.closest("pre");
    const source = code.textContent ?? "";
    if (!pre || !source.trim() || pre.closest(`.${CONTAINER_CLASS}`)) continue;

    const container = document.createElement("div");
    container.className = CONTAINER_CLASS;
    container.setAttribute(SOURCE_ATTR, source);
    pre.replaceWith(container);
    container.append(pre);
  }

  return [...document.querySelectorAll<HTMLElement>(`.${CONTAINER_CLASS}`)];
}

function getContainers(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`.${CONTAINER_CLASS}`)];
}

function buildErrorNode(source: string, error: unknown): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = `${CONTAINER_CLASS}-error`;

  const message = document.createElement("p");
  message.textContent = `Mermaid render failed: ${
    error instanceof Error ? error.message : String(error)
  }`;

  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = source;
  pre.append(code);

  wrapper.append(message, pre);
  return wrapper;
}

function paintFromCache(
  container: HTMLElement,
  source: string,
  theme: Theme
): boolean {
  if (
    container.getAttribute(THEME_ATTR) === theme &&
    container.querySelector("svg")
  ) {
    return true;
  }

  const cached = clientCache.get(theme, source);
  if (!cached) return false;

  const freshId = `mermaid-dev-${renderSeq++}`;
  container.innerHTML = stampCachedSvg(cached, freshId);
  container.setAttribute(THEME_ATTR, theme);
  return true;
}

function tryPaintAllFromCache(
  containers: HTMLElement[],
  theme: Theme
): boolean {
  if (containers.length === 0) return false;

  const prepared: Array<{ container: HTMLElement; html: string | null }> = [];
  for (const container of containers) {
    if (
      container.getAttribute(THEME_ATTR) === theme &&
      container.querySelector("svg")
    ) {
      prepared.push({ container, html: null });
      continue;
    }

    const source = container.getAttribute(SOURCE_ATTR) ?? "";
    const cached = clientCache.get(theme, source);
    if (!cached) {
      return false;
    }

    const freshId = `mermaid-dev-${renderSeq++}`;
    prepared.push({ container, html: stampCachedSvg(cached, freshId) });
  }

  for (const item of prepared) {
    if (item.html !== null) {
      item.container.innerHTML = item.html;
      item.container.setAttribute(THEME_ATTR, theme);
    }
  }
  return true;
}

function sortByViewportProximity(containers: HTMLElement[]): HTMLElement[] {
  const viewportHeight = window.innerHeight || 800;
  return [...containers].sort((a, b) => {
    const rectA = a.getBoundingClientRect();
    const rectB = b.getBoundingClientRect();
    const distA =
      rectA.bottom >= 0 && rectA.top <= viewportHeight
        ? 0
        : Math.min(
            Math.abs(rectA.top),
            Math.abs(rectA.bottom - viewportHeight)
          );
    const distB =
      rectB.bottom >= 0 && rectB.top <= viewportHeight
        ? 0
        : Math.min(
            Math.abs(rectB.top),
            Math.abs(rectB.bottom - viewportHeight)
          );
    return distA - distB;
  });
}

function scheduleOppositeThemePrewarm(currentTheme: Theme, generation: number) {
  // Never dynamically download Mermaid solely for background pre-warming.
  if (!mermaidModule) return;

  const opposite = getOppositeTheme(currentTheme);
  const containers = getContainers();
  const hasUncached = containers.some(container => {
    const source = container.getAttribute(SOURCE_ATTR) ?? "";
    return Boolean(source) && !clientCache.get(opposite, source);
  });
  if (!hasUncached) return;

  cancelIdlePrewarm();

  const runPrewarm = () => {
    idlePrewarmHandle = null;
    if (generation !== pageGeneration || requestedTheme !== currentTheme) {
      return;
    }

    renderChain = renderChain
      .then(async () => {
        if (
          !mermaidModule ||
          generation !== pageGeneration ||
          requestedTheme !== currentTheme
        ) {
          return;
        }

        const uniqueSources = new Set<string>();
        for (const container of getContainers()) {
          const source = container.getAttribute(SOURCE_ATTR) ?? "";
          if (source && !clientCache.get(opposite, source)) {
            uniqueSources.add(source);
          }
        }
        if (uniqueSources.size === 0) return;

        ensureMermaidTheme(mermaidModule, opposite);
        for (const source of uniqueSources) {
          if (
            generation !== pageGeneration ||
            requestedTheme !== currentTheme
          ) {
            return;
          }

          const id = `mermaid-dev-${renderSeq++}`;
          try {
            const { svg } = await mermaidModule.render(id, source);
            clientCache.set(opposite, source, { id, svg });
          } catch {
            document.getElementById(`d${id}`)?.remove();
          }
        }
      })
      .catch(() => {});
  };

  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(runPrewarm, { timeout: 1500 });
    idlePrewarmHandle = { kind: "idle", id };
  } else {
    const id = window.setTimeout(runPrewarm, 200);
    idlePrewarmHandle = { kind: "timeout", id };
  }
}

async function renderAll(theme: Theme, generation: number): Promise<void> {
  if (generation !== pageGeneration || requestedTheme !== theme) return;

  const containers = getContainers();
  if (containers.length === 0) return;

  const uncached: HTMLElement[] = [];
  for (const container of containers) {
    const source = container.getAttribute(SOURCE_ATTR) ?? "";
    if (!paintFromCache(container, source, theme)) {
      uncached.push(container);
    } else {
      activeTheme = null;
    }
  }

  if (uncached.length === 0) {
    activeTheme = theme;
    scheduleOppositeThemePrewarm(theme, generation);
    return;
  }

  const mermaid = await loadMermaid();
  if (generation !== pageGeneration || requestedTheme !== theme) return;

  ensureMermaidTheme(mermaid, theme);

  const ordered = sortByViewportProximity(uncached);
  const groupedBySource = new Map<string, HTMLElement[]>();
  for (const container of ordered) {
    const source = container.getAttribute(SOURCE_ATTR) ?? "";
    const group = groupedBySource.get(source);
    if (group) {
      group.push(container);
    } else {
      groupedBySource.set(source, [container]);
    }
  }

  let renderedGroups = 0;
  for (const [source, targets] of groupedBySource) {
    if (generation !== pageGeneration || requestedTheme !== theme) return;

    const existing = clientCache.get(theme, source);
    if (existing) {
      activeTheme = null;
      for (const target of targets) {
        const freshId = `mermaid-dev-${renderSeq++}`;
        target.innerHTML = stampCachedSvg(existing, freshId);
        target.setAttribute(THEME_ATTR, theme);
      }
      continue;
    }

    const id = `mermaid-dev-${renderSeq++}`;
    try {
      const { svg, bindFunctions } = await mermaid.render(id, source);
      clientCache.set(theme, source, { id, svg });

      // Abort DOM mutation if user switched themes or navigated while rendering
      if (generation !== pageGeneration || requestedTheme !== theme) {
        return;
      }

      activeTheme = null;
      const primary = targets[0];
      primary.innerHTML = svg;
      primary.setAttribute(THEME_ATTR, theme);
      bindFunctions?.(primary);

      for (let i = 1; i < targets.length; i += 1) {
        const duplicate = targets[i];
        const dupId = `mermaid-dev-${renderSeq++}`;
        duplicate.innerHTML = stampCachedSvg({ id, svg }, dupId);
        duplicate.setAttribute(THEME_ATTR, theme);
      }
    } catch (error) {
      document.getElementById(`d${id}`)?.remove();
      if (generation !== pageGeneration || requestedTheme !== theme) {
        return;
      }
      activeTheme = null;
      for (const target of targets) {
        target.removeAttribute(THEME_ATTR);
        target.replaceChildren(buildErrorNode(source, error));
      }
    }

    renderedGroups += 1;
    if (renderedGroups < groupedBySource.size) {
      await yieldFrame();
    }
  }

  if (generation === pageGeneration && requestedTheme === theme) {
    activeTheme = theme;
    scheduleOppositeThemePrewarm(theme, generation);
  }
}

function scheduleRender(theme: Theme) {
  requestedTheme = theme;
  const scheduledGeneration = pageGeneration;

  renderChain = renderChain
    .then(async () => {
      isRendering = true;
      try {
        while (
          scheduledGeneration === pageGeneration &&
          requestedTheme &&
          requestedTheme !== activeTheme
        ) {
          const themeToRender = requestedTheme;
          await renderAll(themeToRender, scheduledGeneration);
          if (
            scheduledGeneration === pageGeneration &&
            requestedTheme === themeToRender &&
            activeTheme !== themeToRender
          ) {
            break;
          }
        }
      } finally {
        isRendering = false;
      }
    })
    .catch(() => {});
}

document.addEventListener("astro:before-swap", () => {
  pageGeneration += 1;
  cancelIdlePrewarm();
});

document.addEventListener("astro:page-load", () => {
  pageGeneration += 1;
  cancelIdlePrewarm();
  activeTheme = null;
  requestedTheme = null;

  const containers = collectContainers();
  if (containers.length === 0) return;

  const theme = getCurrentTheme();
  requestedTheme = theme;

  if (!isRendering && tryPaintAllFromCache(containers, theme)) {
    activeTheme = theme;
    scheduleOppositeThemePrewarm(theme, pageGeneration);
    return;
  }

  scheduleRender(theme);
});

document.addEventListener("theme-changed", event => {
  const theme = (event as CustomEvent<{ theme?: Theme }>).detail?.theme;
  if (theme !== "light" && theme !== "dark") return;
  if (theme === requestedTheme) return;

  const containers = getContainers();
  if (containers.length === 0) return;

  cancelIdlePrewarm();
  requestedTheme = theme;

  if (!isRendering && tryPaintAllFromCache(containers, theme)) {
    activeTheme = theme;
    scheduleOppositeThemePrewarm(theme, pageGeneration);
    return;
  }

  scheduleRender(theme);
});
