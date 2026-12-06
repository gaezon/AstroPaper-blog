import { ensureTrailingSlash, sanitizePath } from "@/utils/url";

function syncBackNavigation() {
  const mainContent = document.querySelector<HTMLElement>("#main-content");
  const pageBackUrl = mainContent?.dataset.backurl;
  if (pageBackUrl) {
    sessionStorage.setItem(
      "backUrl",
      ensureTrailingSlash(sanitizePath(pageBackUrl))
    );
  }

  const backButton = document.querySelector<HTMLAnchorElement>("#back-button");
  const storedBackUrl = sessionStorage.getItem("backUrl");
  if (backButton && storedBackUrl) {
    backButton.href = ensureTrailingSlash(sanitizePath(storedBackUrl));
  }
}

syncBackNavigation();
document.addEventListener("astro:page-load", syncBackNavigation);
