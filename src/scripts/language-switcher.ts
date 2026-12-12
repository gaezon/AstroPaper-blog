function initLanguageSwitcher() {
  const link = document.querySelector<HTMLAnchorElement>(
    "header a[data-locale]"
  );
  const locale = link?.dataset.locale;
  if (!link || !locale) return;

  const syncUrl = () => {
    // The missing-translation page supplies its own return link.
    const base = link.dataset.baseHref;
    if (!base) return;
    const target = new URL(base, location.origin);
    if (!target.search) target.search = location.search;
    if (!target.hash) target.hash = location.hash;
    link.href = target.pathname + target.search + target.hash;
  };

  syncUrl();
  link.addEventListener("click", () => {
    syncUrl();
    try {
      localStorage.setItem("preferred-locale", locale);
    } catch {
      // The link still works with storage disabled.
    }
  });
}

initLanguageSwitcher();
document.addEventListener("astro:after-swap", initLanguageSwitcher);
