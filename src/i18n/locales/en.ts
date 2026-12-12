import type zhCNMessages from "./zh-CN";
import type { DeepStringRecord } from "../types";

const enMessages = {
  // Site basic information
  site: {
    title: "Gaazeon's Blog",
    description:
      "Gaazeon's personal blog: first-hand notes on software development, self-hosted services, developer tools, and networking — including the mistakes made along the way.",
  },

  // Navigation related
  nav: {
    home: "Home",
    about: "About",
    blog: "Blog",
    archives: "Archives",
    search: "Search",
    tags: "Tags",
    milestones: "Milestones",
  },

  // Homepage
  index: {
    pageTitle: "Gaazeon's Blog — Self-Hosting, Dev Tools & Networking Notes",
    introduction:
      "I write about the tools I run at home and the problems I hit in production. These English guides include my OpenWrt routes and a two-machine OBS setup.",
    readingList: "Start here",
    networking: {
      label: "Connect two LANs",
      slug: "tailscale-site-to-site-openwrt-p2p",
    },
    streaming: {
      label: "Delay an OBS stream",
      slug: "obs-live-streaming-safe-broadcast-delay-pitfalls",
    },
    dividends: { label: "Check IBKR DRIP fees", slug: "ibkr-drip" },
    featuredPosts: "Featured Posts",
    recentPosts: "Recent Posts",
    viewAllPosts: "View All Posts",
  },

  // Post related
  post: {
    views: "views",
    tableOfContents: "Table of Contents",
    backToTop: "Back to Top",
    previousPost: "Previous Post",
    nextPost: "Next Post",
    relatedPosts: "Related Posts",
    editPost: "Suggest Changes",
    listTitle: "All Posts",
    listDescription:
      "Browse all technical articles and tutorials published on Gaazeon's blog.",
  },

  // Archives page
  archives: {
    onePost: "{{count}} post",
    manyPosts: "{{count}} posts",
    title: "Post Archives",
    description: "All posts organized by date",
  },

  // Search related
  search: {
    devHint: "To generate a missing local search index, run",
    title: "Search",
    placeholder: "Search posts...",
    metaDescription:
      "Search Gaazeon's blog for technical articles, tutorials, programming guides, and development insights. Quickly find the knowledge and tools you need.",
    pagefind: {
      placeholder: "Search posts",
      clearSearch: "Clear",
      loadMore: "Load more results",
      searchLabel: "Site search",
      filtersLabel: "Filters",
      zeroResults: "No posts found for [SEARCH_TERM]",
      manyResults: "Found [COUNT] posts for [SEARCH_TERM]",
      oneResult: "Found [COUNT] post for [SEARCH_TERM]",
      totalZeroResults: "No results",
      totalOneResult: "[COUNT] result",
      totalManyResults: "[COUNT] results",
      altSearch:
        "No posts found for [SEARCH_TERM]. Showing results for [DIFFERENT_TERM] instead",
      searchSuggestion:
        "No posts found for [SEARCH_TERM]. Try one of the following searches.",
      searching: "Searching [SEARCH_TERM]...",
      resultsLabel: "Search Results",
      keyboardNavigate: "Navigate",
      keyboardSelect: "Select",
      keyboardClear: "Clear",
      keyboardClose: "Close",
      keyboardSearch: "Search",
      errorSearch: "Search failed",
      filterSelectedOne: "[COUNT] selected",
      filterSelectedMany: "[COUNT] selected",
      inputHint: "Results will appear as you type",
      loading: "Loading",
    },
  },

  // Tags related
  tags: {
    title: "Tags",
    allTags: "All Tags",
    description:
      "Explore all topics covered on Gaazeon's blog, from web development and frontend frameworks to productivity tools and efficiency tips.",
    postsWithTag: "Posts with this tag",
  },

  // Pagination related
  pagination: {
    previous: "Previous",
    prev: "Prev",
    next: "Next",
    page: "Page {{current}} of {{total}}",
    pageOnly: "Page {{page}}",
  },

  // Language switching
  language: {
    selectLanguage: "Select Language",
    translationNotFound: "Translation Not Available",
    missing: {
      chinese: "Chinese",
      english: "English",
      currentArticleFallback: "this article",
      title: "{{language}} Translation Not Available",
      description:
        'The article "{{title}}" is not yet available in {{language}}.',
      back: "Go Back",
      readAvailable: "Read in {{language}}",
      browseAll: "Browse all {{language}} posts",
    },
  },

  // Theme switching
  theme: {
    toggle: "Toggle Theme",
    switchToLight: "Switch to light theme",
    switchToDark: "Switch to dark theme",
  },

  // Comments
  comment: {
    title: "Discussion",
    placeholder: "Share your thoughts. Anonymous comments are welcome.",
    loadTrigger: "Load comments",
    autoLoadHint: "Or scroll near this section to load automatically",
    loading: "Loading comments...",
    loadError: "Failed to load the comment system. Please try again later.",
  },

  // Footer
  footer: {
    copyright: "© {{year}} {{author}}",
  },

  // Common UI text
  ui: {
    close: "Close",
    back: "Back",
    menu: "Menu",
    contact: "Contact",
    rss: "RSS",
    skipToContent: "Skip to content",
    skipTableOfContents: "Skip table of contents",
    readArticle: "Read article: {{title}}",
    updated: "Updated:",
    privacyPolicy: "Privacy Policy",
    openToc: "Open Table of Contents",
    closeToc: "Close Table of Contents",
    socialLinks: "Contact me:",
    sharePostOn: "Share this article on:",
    copyCode: "Copy",
    copiedCode: "Copied",
    zoomImage: "Zoom image",
    imagePreview: "Image preview",
    closeImagePreview: "Close image preview",
    emailMe: "Send an email",
    githubMe: "GitHub",
    sourceCode: "Source",
    analyticsSource: "Analytics source",
    emailService: "email",
    sharePostVia: "Share this post via {{service}}",
  },

  // Time and date
  datetime: {
    months: {
      january: "January",
      february: "February",
      march: "March",
      april: "April",
      may: "May",
      june: "June",
      july: "July",
      august: "August",
      september: "September",
      october: "October",
      november: "November",
      december: "December",
    },
  },

  // Error pages
  error: {
    notFound: {
      title: "Page Not Found",
      description: "Sorry, the page you're looking for doesn't exist.",
      backHome: "Return to Home",
    },
  },
} satisfies DeepStringRecord<typeof zhCNMessages>;

export default enMessages;
