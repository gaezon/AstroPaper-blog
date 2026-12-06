import { ensureTrailingSlash, sanitizePath } from "@/utils/url";

interface TranslationMissingPayload {
  copy: {
    english: string;
    chinese: string;
    fallbackTitle: string;
    titleTemplate: string;
    descriptionTemplate: string;
    readAvailableTemplate: string;
    browseAllTemplate: string;
  };
  postTitleByPath: Record<string, string>;
}

function renderTemplate(
  template: string,
  values: Record<string, string>
): string {
  return Object.entries(values).reduce(
    (output, [key, value]) => output.replaceAll(key, value),
    template
  );
}

function initTranslationNotFound() {
  const root = document.querySelector<HTMLElement>(
    "[data-translation-missing]"
  );
  if (!root) return;

  const backButton = root.querySelector<HTMLButtonElement>(
    "[data-back-trigger]"
  );
  if (backButton && backButton.dataset.bound !== "true") {
    backButton.dataset.bound = "true";
    backButton.addEventListener("click", () => history.back());
  }

  const payloadEl = root.querySelector<HTMLScriptElement>(
    "[data-missing-payload]"
  );
  if (!payloadEl?.textContent) return;

  const { copy, postTitleByPath } = JSON.parse(
    payloadEl.textContent
  ) as TranslationMissingPayload;

  const params = new URLSearchParams(window.location.search);
  const targetParam = params.get("target");
  const defaultTargetLocale =
    root.dataset.defaultTarget === "zh-CN" ? "zh-CN" : "en";
  const targetLocale =
    targetParam === "zh-CN" || targetParam === "en"
      ? targetParam
      : defaultTargetLocale;

  const rawPath = params.get("path") || "/";
  let decodedPath = rawPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    // Keep raw path when percent-decoding fails.
  }

  const currentPath = ensureTrailingSlash(sanitizePath(decodedPath));
  const missingLanguage =
    targetLocale === "zh-CN" ? copy.chinese : copy.english;
  const availableLanguage =
    targetLocale === "zh-CN" ? copy.english : copy.chinese;
  const title = postTitleByPath[currentPath] || copy.fallbackTitle;
  const browseAllLink = targetLocale === "zh-CN" ? "/en/posts/" : "/posts/";

  const heading = root.querySelector("[data-missing-title]");
  const description = root.querySelector("[data-missing-description]");
  const availableLink = root.querySelector<HTMLAnchorElement>(
    "[data-available-link]"
  );
  const browseLink =
    root.querySelector<HTMLAnchorElement>("[data-browse-link]");

  const readAvailable = renderTemplate(copy.readAvailableTemplate, {
    __LANGUAGE__: availableLanguage,
  });
  const browseAll = renderTemplate(copy.browseAllTemplate, {
    __LANGUAGE__: availableLanguage,
  });

  if (heading) {
    heading.textContent = renderTemplate(copy.titleTemplate, {
      __LANGUAGE__: missingLanguage,
    });
  }
  if (description) {
    description.textContent = renderTemplate(copy.descriptionTemplate, {
      __TITLE__: title,
      __LANGUAGE__: missingLanguage,
    });
  }
  if (availableLink) {
    availableLink.href = currentPath;
    availableLink.setAttribute("aria-label", readAvailable);
    availableLink.textContent = readAvailable;
  }
  if (browseLink) {
    browseLink.href = browseAllLink;
    browseLink.textContent = browseAll;
  }

  document
    .querySelectorAll<HTMLAnchorElement>(
      ".language-switcher-dropdown a[data-locale]"
    )
    .forEach(link => {
      link.href =
        link.dataset.locale === targetLocale
          ? `${window.location.pathname}${window.location.search}`
          : currentPath;
      link.dataset.baseHref = link.href;
    });
}

initTranslationNotFound();
document.addEventListener("astro:page-load", initTranslationNotFound);
