interface Section {
  title: string;
  url: string;
  excerpt: string;
}
interface Article {
  meta: { title: string };
  url: string;
  excerpt: string;
  sub_results: Section[];
}
interface Hit {
  data(): Promise<Article>;
}
interface Index {
  search(query: string): Promise<{ results: Hit[] }>;
  destroy(): void;
}

// The index is generated after Astro builds the site.
async function openIndex(): Promise<Index> {
  const url = new URL("/pagefind/pagefind.js", location.origin).href;
  const pagefind = await import(/* @vite-ignore */ url);
  return pagefind.createInstance({ excerptLength: 55 });
}

// Pagefind escapes text and marks matches. Only reconstruct text and marks.
function excerpt(html: string, heading: string) {
  const source = document.createElement("template");
  source.innerHTML = html;
  const text = source.content.textContent ?? "";
  let skip = text.startsWith(heading) ? heading.length : 0;
  skip +=
    text.slice(skip).match(/^[\s，。、：；！？,.:;!?]+/u)?.[0].length ?? 0;
  const fragment = document.createDocumentFragment();
  for (const node of source.content.childNodes) {
    const value = node.textContent ?? "";
    const rest = value.slice(skip);
    skip = Math.max(0, skip - value.length);
    if (!rest) continue;
    if (node.nodeName === "MARK") {
      const mark = document.createElement("mark");
      mark.textContent = rest;
      fragment.append(mark);
    } else fragment.append(rest);
  }
  return fragment;
}

function renderResult(
  template: HTMLTemplateElement,
  article: Article,
  label: string
) {
  const item = template.content.firstElementChild!.cloneNode(
    true
  ) as HTMLElement;
  const link = item.querySelector("a")!;
  link.href = article.url;
  link.textContent = article.meta.title;
  const sections = article.sub_results.filter(
    s =>
      s.title &&
      s.title !== article.meta.title &&
      s.url.includes("#") &&
      !/#(article-title|footnote|fn-)/i.test(s.url)
  );
  const summary = item.querySelector("p")!;
  // A title-only match can be truncated before the body starts.
  for (const match of [
    ...sections,
    { excerpt: article.excerpt, title: article.meta.title },
  ]) {
    const snippet = excerpt(match.excerpt, match.title);
    const text = snippet.textContent?.trim();
    if (!text || match.title.startsWith(text)) continue;
    summary.append(snippet);
    break;
  }
  if (!summary.hasChildNodes()) summary.remove();
  const links = item.querySelector("div")!;
  if (!sections.length) links.remove();
  else {
    links.setAttribute("role", "group");
    links.setAttribute("aria-label", label);
    for (const section of sections.slice(0, 2)) {
      const anchor = document.createElement("a");
      anchor.href = section.url;
      anchor.textContent = section.title;
      anchor.className =
        "inline-flex min-h-11 items-center wrap-anywhere underline decoration-foreground/30 underline-offset-4 hover:text-accent sm:min-h-8";
      links.append(anchor);
    }
  }
  return item;
}

function initSearch() {
  const search = document.querySelector<HTMLElement>("#pagefind-search");
  if (!search) return;
  const labels = JSON.parse(search.dataset.labels!);
  const form = search.querySelector("form")!;
  const input = form.querySelector("input")!;
  const clear = form.querySelector("button")!;
  const status = document.querySelector<HTMLElement>("main [role=status]")!;
  const list = document.getElementById("search-results")!;
  const template =
    document.querySelector<HTMLTemplateElement>("#search-result")!;
  const more = document.querySelector<HTMLButtonElement>("#more-results")!;
  let index: Promise<Index> | undefined;
  let hits: Hit[] = [];
  let version = 0;
  let timer: number;
  const batchSize = 5;

  function failed(id: number) {
    if (id !== version) return;
    status.textContent = labels.errorSearch;
    more.hidden = true;
  }

  async function append(id: number) {
    more.disabled = true;
    const start = list.childElementCount;
    try {
      const articles = await Promise.all(
        hits.slice(start, start + batchSize).map(hit => hit.data())
      );
      if (id !== version) return;
      list.append(
        ...articles.map(article =>
          renderResult(template, article, labels.sections)
        )
      );
      more.hidden = list.childElementCount >= hits.length;
      if (start) list.children[start]?.querySelector("a")?.focus();
    } catch {
      failed(id);
    } finally {
      if (id === version) more.disabled = false;
    }
  }

  async function run(query: string, id: number) {
    try {
      index ??= openIndex();
      const engine = await index;
      if (id !== version) return;
      const { results } = await engine.search(query);
      if (id !== version) return;
      hits = results;
      status.textContent =
        hits.length === 0
          ? labels.zeroResults
          : (hits.length === 1 ? labels.oneResult : labels.manyResults).replace(
              "[COUNT]",
              String(hits.length)
            );
      if (hits.length) await append(id);
    } catch {
      failed(id);
    }
  }

  function update() {
    const id = ++version;
    clearTimeout(timer);
    const query = input.value.trim();
    clear.hidden = !input.value;
    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    history.replaceState(history.state, "", url);
    try {
      sessionStorage.setItem("backUrl", url.pathname + url.search);
    } catch {
      /* Storage is optional. */
    }
    list.replaceChildren();
    more.hidden = true;
    status.textContent = query ? labels.searching : "";
    if (query) timer = window.setTimeout(() => run(query, id), 180);
  }

  form.onsubmit = e => {
    e.preventDefault();
    update();
  };
  form.onreset = e => {
    e.preventDefault();
    input.value = "";
    update();
    input.focus();
  };
  input.oninput = e => {
    if (!(e as InputEvent).isComposing) update();
  };
  input.addEventListener("compositionend", update);
  more.onclick = () => append(version);
  input.value = new URLSearchParams(location.search).get("q") ?? "";
  update();
  if (!input.value) input.focus();
  document.addEventListener(
    "astro:before-swap",
    () => {
      version++;
      clearTimeout(timer);
      index?.then(
        engine => engine.destroy(),
        () => {}
      );
    },
    { once: true }
  );
}

document.addEventListener("astro:page-load", initSearch);
