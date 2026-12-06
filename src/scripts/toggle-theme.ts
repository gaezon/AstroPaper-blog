type Theme = "light" | "dark";

type AstroBeforeSwapEvent = Event & {
  newDocument: Document;
};

const storageKey = "theme";
const themeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
const themeColorByMode: Record<Theme, string> = {
  light: "#fdfdfd",
  dark: "#212737",
};

function isTheme(value: string | null): value is Theme {
  return value === "light" || value === "dark";
}

function readStoredTheme(): Theme | null {
  try {
    const storedTheme = localStorage.getItem(storageKey);
    return isTheme(storedTheme) ? storedTheme : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(theme: Theme) {
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // noop
  }
}

function getDocumentTheme(): Theme {
  const themeValue = document.documentElement.getAttribute("data-theme");
  if (isTheme(themeValue)) return themeValue;

  return readStoredTheme() ?? (themeMediaQuery.matches ? "dark" : "light");
}

let themeValue: Theme = getDocumentTheme();

function updateThemeButtonLabel() {
  const themeBtn = document.querySelector<HTMLButtonElement>("#theme-btn");
  if (!themeBtn) return;

  const labelLight =
    themeBtn.getAttribute("data-label-light") ?? "Switch to light theme";
  const labelDark =
    themeBtn.getAttribute("data-label-dark") ?? "Switch to dark theme";

  themeBtn.setAttribute(
    "aria-label",
    themeValue === "dark" ? labelLight : labelDark
  );
}

function updateThemeColorMeta() {
  document
    .querySelector<HTMLMetaElement>("meta[name='theme-color']")
    ?.setAttribute("content", themeColorByMode[themeValue]);
}

function updateMermaidMedia(theme: Theme) {
  document
    .querySelectorAll<HTMLSourceElement>('source[id^="mermaid-dark-"]')
    .forEach(el => {
      el.setAttribute("media", theme === "dark" ? "all" : "none");
    });
}

function reflectPreference() {
  document.documentElement.setAttribute("data-theme", themeValue);
  updateThemeButtonLabel();
  updateThemeColorMeta();
  updateMermaidMedia(themeValue);

  document.dispatchEvent(
    new CustomEvent("theme-changed", {
      detail: { theme: themeValue },
    })
  );
}

function handleThemeToggleClick() {
  themeValue = themeValue === "light" ? "dark" : "light";
  writeStoredTheme(themeValue);
  reflectPreference();
}

function bindThemeButton() {
  const themeBtn = document.querySelector<HTMLButtonElement>("#theme-btn");
  if (!themeBtn || themeBtn.getAttribute("data-theme-bound") === "true") {
    return;
  }

  themeBtn.setAttribute("data-theme-bound", "true");
  themeBtn.addEventListener("click", handleThemeToggleClick);
}

function initThemeFeature() {
  themeValue = getDocumentTheme();
  reflectPreference();
  bindThemeButton();
}

initThemeFeature();

document.addEventListener("astro:after-swap", initThemeFeature);

document.addEventListener("astro:before-swap", event => {
  const { newDocument } = event as AstroBeforeSwapEvent;
  newDocument.documentElement.setAttribute("data-theme", themeValue);
  newDocument
    .querySelector<HTMLMetaElement>("meta[name='theme-color']")
    ?.setAttribute("content", themeColorByMode[themeValue]);
});

themeMediaQuery.addEventListener("change", event => {
  if (readStoredTheme()) return;

  themeValue = event.matches ? "dark" : "light";
  reflectPreference();
});
