import type zhCNMessages from "./zh-CN";
import type { DeepStringRecord } from "../types";

const enMessages = {
  // Site basic information
  site: {
    title: "Gaazeon's Blog",
    description:
      "Gaazeon's personal blog about code, books, and everyday life. Notes on things I've tried and questions I'm still thinking about.",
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
    pageTitle: "Gaazeon's Blog — Notes on Code and Everyday Life",
    introduction:
      "I write to think things through. Here you'll find notes on tools I tinker with, small moments from everyday life, and questions that stay with me after I close a book.",
    featuredPosts: "Start here",
    essay: { label: "Why I Started Blogging", slug: "why-i-started-blogging" },
    bookmarks: {
      label: "Building My Own Bookmark Library with Karakeep",
      slug: "self-host-hoarder-replace-cubox",
    },
    dividends: {
      label: "Is IBKR Dividend Reinvestment Really Free?",
      slug: "ibkr-drip",
    },
    recentPosts: "Recent writing",
    viewAllPosts: "View All Posts",
  },

  // Post related
  post: {
    views: "views",
    tableOfContents: "Table of Contents",
    backToTop: "Back to Top",
    previousPost: "Previous Post",
    nextPost: "Next Post",
    relatedPosts: "Continue reading",
    editPost: "Suggest Changes",
    listTitle: "All Posts",
    listDescription: "New and recently updated posts appear first.",
  },

  // Archives page
  archives: {
    onePost: "{{count}} post",
    manyPosts: "{{count}} posts",
    title: "Post Archives",
    description: "Posts by original publication date.",
  },

  // Search related
  search: {
    title: "Search",
    placeholder: "Enter a keyword",
    metaDescription:
      "Search Gaazeon's writing on tools, books, and everyday life.",
    clearSearch: "Clear search",
    loadMore: "Show more posts",
    zeroResults: "No posts found. Try another keyword.",
    oneResult: "[COUNT] post found",
    manyResults: "[COUNT] posts found",
    searching: "Searching…",
    errorSearch: "Search is unavailable. Please try again later.",
    sections: "Matching sections",
  },

  // Tags related
  tags: {
    title: "Tags",
    allTags: "All Tags",
    description:
      "Browse Gaazeon's writing by topic, from tools and technology to investing and personal essays.",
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
      description:
        "This page may have moved. Remember a word or two from the title?",
      search: "Search posts",
      backHome: "Return to Home",
    },
  },
} satisfies DeepStringRecord<typeof zhCNMessages>;

export default enMessages;
