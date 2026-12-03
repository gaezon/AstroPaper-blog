/**
 * Client-side Mermaid fallback renderer.
 *
 * Build-time Mermaid rendering (rehype-mermaid) only runs in GitHub Actions,
 * so everywhere else raw ```mermaid code blocks survive into the HTML. This
 * script renders those blocks in the browser with the exact same theme
 * variables as the build-time pipeline, so local preview matches production.
 *
 * Layout.astro only renders this <script> tag when the fallback is enabled
 * (!GITHUB_ACTIONS), so CI-built pages never load any Mermaid JavaScript.
 */
import {
  createThemeVariables,
  darkThemeColors,
  lightThemeColors,
} from "@/utils/mermaidTheme";

type Theme = "light" | "dark";
type MermaidModule = typeof import("mermaid").default;

const CONTAINER_CLASS = "mermaid-dev-preview";
const SOURCE_ATTR = "data-mermaid-source";

let mermaidModule: MermaidModule | null = null;
/** Theme of the last render that finished. */
let activeTheme: Theme | null = null;
/** Theme requested by the latest page load or toggle. May differ from activeTheme while a render is in flight. */
let requestedTheme: Theme | null = null;
let renderSeq = 0;
let renderChain: Promise<void> = Promise.resolve();

function getCurrentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

async function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidModule) {
    mermaidModule = (await import("mermaid")).default;
  }
  return mermaidModule;
}

/**
 * Wrap raw mermaid code blocks without removing them.
 * The original <pre> stays visible until renderOne replaces it with an SVG
 * or a syntax-error fallback. A failed module import therefore still leaves
 * the source on the page.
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

async function renderOne(container: HTMLElement, mermaid: MermaidModule) {
  const source = container.getAttribute(SOURCE_ATTR) ?? "";
  const id = `mermaid-dev-${renderSeq++}`;

  try {
    const { svg, bindFunctions } = await mermaid.render(id, source);
    container.innerHTML = svg;
    bindFunctions?.(container);
  } catch (error) {
    // mermaid.render leaves a temporary #d{id} element behind on failure
    document.getElementById(`d${id}`)?.remove();
    container.replaceChildren(buildErrorNode(source, error));
  }
}

async function renderAll(theme: Theme) {
  const containers = document.querySelectorAll<HTMLElement>(
    `.${CONTAINER_CLASS}`
  );
  if (containers.length === 0) return;

  const mermaid = await loadMermaid();
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    themeVariables: createThemeVariables(
      theme === "dark" ? darkThemeColors : lightThemeColors
    ),
  });

  for (const container of containers) {
    await renderOne(container, mermaid);
  }

  activeTheme = theme;
}

/**
 * Serialize renders so mermaid.initialize calls cannot interleave.
 * An in-flight render is allowed to finish. If the reader picked another
 * theme before it finished, render that theme next instead of trusting
 * activeTheme, which still names the previous completed render.
 */
function scheduleRender(theme: Theme) {
  requestedTheme = theme;
  renderChain = renderChain
    .then(async () => {
      while (requestedTheme && requestedTheme !== activeTheme) {
        const themeToRender = requestedTheme;
        await renderAll(themeToRender);
        if (requestedTheme === themeToRender && activeTheme !== themeToRender) {
          break;
        }
      }
    })
    .catch(() => {});
}

document.addEventListener("astro:page-load", () => {
  activeTheme = null;
  requestedTheme = null;
  if (collectContainers().length === 0) return;
  scheduleRender(getCurrentTheme());
});

document.addEventListener("theme-changed", event => {
  const theme = (event as CustomEvent<{ theme?: Theme }>).detail?.theme;
  if (theme !== "light" && theme !== "dark") return;
  if (theme === requestedTheme) return;
  if (!document.querySelector(`.${CONTAINER_CLASS}`)) return;
  scheduleRender(theme);
});
