export default {
  // Site meta
  site: {
    title: "Gaazeon 的博客",
    description:
      "Gaazeon 的个人技术博客，记录软件开发、自托管服务、开发工具与网络配置的第一手实践笔记，也偶尔写写踩过的坑和折腾的过程。",
  },

  // Navigation
  nav: {
    home: "首页",
    about: "关于",
    blog: "文章",
    archives: "归档",
    search: "搜索",
    tags: "标签",
    milestones: "里程碑",
  },

  // Home
  index: {
    pageTitle: "Gaazeon 的博客 — 自托管、开发工具与网络实践笔记",
    introduction:
      "我是 Gaazeon。这里记录我在家里和学校搭网络、折腾自托管服务的经历，也写直播现场遇到的麻烦，以及我是怎么排查的。",
    readingList: "推荐阅读",
    networking: {
      label: "OpenWrt 异地组网",
      slug: "tailscale-site-to-site-connect",
    },
    streaming: { label: "OBS 直播延时", slug: "OBS-safe-broadcast-pitfalls" },
    dividends: {
      label: "IBKR 股息再投资费用",
      slug: "is-ibkr-drip-really-commission-free",
    },
    featuredPosts: "精选文章",
    recentPosts: "最新文章",
    viewAllPosts: "查看所有文章",
  },

  // Post
  post: {
    views: "次阅读",
    tableOfContents: "目录",
    backToTop: "返回顶部",
    previousPost: "上一篇",
    nextPost: "下一篇",
    relatedPosts: "相关推荐",
    editPost: "建议修改",
    listTitle: "所有文章",
    listDescription: "浏览 Gaazeon 博客发布的全部技术文章与教程。",
  },

  // Archives page
  archives: {
    onePost: "{{count}} 篇",
    manyPosts: "{{count}} 篇",
    title: "文章归档",
    description: "所有文章按时间归档",
  },

  // Search
  search: {
    devHint: "本地预览若缺少搜索索引，请先运行",
    title: "搜索",
    placeholder: "搜索文章...",
    metaDescription:
      "在 Gaazeon 博客中搜索技术文章与教程，快速找到所需的编程知识、工具指南和开发经验。",
    pagefind: {
      placeholder: "搜索文章",
      clearSearch: "清空",
      loadMore: "加载更多结果",
      searchLabel: "站内搜索",
      filtersLabel: "筛选",
      zeroResults: "未找到与 [SEARCH_TERM] 相关的文章",
      manyResults: "找到 [COUNT] 篇与 [SEARCH_TERM] 相关的文章",
      oneResult: "找到 [COUNT] 篇与 [SEARCH_TERM] 相关的文章",
      totalZeroResults: "暂无搜索结果",
      totalOneResult: "[COUNT] 篇结果",
      totalManyResults: "[COUNT] 篇结果",
      altSearch:
        "未找到与 [SEARCH_TERM] 相关的文章，正在显示与 [DIFFERENT_TERM] 相关的结果",
      searchSuggestion:
        "未找到与 [SEARCH_TERM] 相关的文章。可以尝试以下搜索词。",
      searching: "正在搜索 [SEARCH_TERM]...",
      resultsLabel: "搜索结果",
      keyboardNavigate: "导航",
      keyboardSelect: "选择",
      keyboardClear: "清空",
      keyboardClose: "关闭",
      keyboardSearch: "搜索",
      errorSearch: "搜索失败",
      filterSelectedOne: "已选择 [COUNT] 项",
      filterSelectedMany: "已选择 [COUNT] 项",
      inputHint: "输入关键词后将显示搜索结果",
      loading: "加载中",
    },
  },

  // Tags
  tags: {
    title: "标签",
    allTags: "所有标签",
    description:
      "探索 Gaazeon 博客涵盖的所有主题，从 Web 开发到工具使用与效率提升。",
    postsWithTag: "包含此标签的文章",
  },

  // Pagination
  pagination: {
    previous: "上一页",
    prev: "上一页",
    next: "下一页",
    page: "第 {{current}}/{{total}} 页",
    pageOnly: "第 {{page}} 页",
  },

  // Language switcher
  language: {
    selectLanguage: "选择语言",
    translationNotFound: "暂无对应译文",
    missing: {
      chinese: "中文",
      english: "英文",
      currentArticleFallback: "本文",
      title: "暂无{{language}}译文",
      description: "文章「{{title}}」暂无{{language}}译文。",
      back: "返回上一页",
      readAvailable: "阅读{{language}}原文",
      browseAll: "浏览全部{{language}}文章",
    },
  },

  // Theme switcher
  theme: {
    toggle: "切换主题",
    switchToLight: "切换到浅色模式",
    switchToDark: "切换到深色模式",
  },

  // Comments
  comment: {
    title: "留言",
    placeholder: "写下你的想法，也可以匿名留言。",
    loadTrigger: "点击加载评论",
    autoLoadHint: "或滚动到评论区附近自动加载",
    loading: "正在加载评论...",
    loadError: "评论系统加载失败，请稍后重试。",
  },

  // Footer
  footer: {
    copyright: "© {{year}} {{author}}",
  },

  // Generic UI copy
  ui: {
    close: "关闭",
    back: "返回",
    menu: "菜单",
    contact: "联系",
    rss: "RSS",
    skipToContent: "跳至正文",
    skipTableOfContents: "跳过目录",
    readArticle: "阅读文章：{{title}}",
    updated: "更新于",
    privacyPolicy: "隐私政策",
    openToc: "打开文章目录",
    closeToc: "关闭目录",
    socialLinks: "联系方式：",
    sharePostOn: "分享到：",
    copyCode: "复制",
    copiedCode: "已复制",
    zoomImage: "查看图片",
    imagePreview: "图片预览",
    closeImagePreview: "关闭图片预览",
    emailMe: "发送邮件",
    githubMe: "GitHub",
    sourceCode: "源码",
    analyticsSource: "统计源码",
    emailService: "电子邮件",
    sharePostVia: "通过{{service}}分享文章",
  },

  // Date and time
  datetime: {
    months: {
      january: "一月",
      february: "二月",
      march: "三月",
      april: "四月",
      may: "五月",
      june: "六月",
      july: "七月",
      august: "八月",
      september: "九月",
      october: "十月",
      november: "十一月",
      december: "十二月",
    },
  },

  // Error pages
  error: {
    notFound: {
      title: "页面未找到",
      description: "抱歉，您访问的页面不存在。",
      backHome: "返回首页",
    },
  },
};
