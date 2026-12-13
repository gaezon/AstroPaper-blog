export default {
  // Site meta
  site: {
    title: "Gaazeon 的博客",
    description:
      "Gaazeon 的个人博客。写代码，也写生活，记录动手尝试的过程、阅读时的疑问和日常里的所思所感。",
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
    pageTitle: "Gaazeon 的博客 — 写代码，也写生活",
    introduction:
      "我喜欢把想法写下来。这里有折腾工具的笔记，有日常里的小事，也有那些合上书后还在想的问题。",
    featuredPosts: "从这里开始",
    essay: { label: "我為什麼要寫博客", slug: "Why-did-I-start-blogging" },
    bookmarks: {
      label: "用 Karakeep 搭建自己的收藏夹",
      slug: "hoarder-app-replace-cubox",
    },
    dividends: {
      label: "IBKR 股息再投资真的免佣金吗？",
      slug: "is-ibkr-drip-really-commission-free",
    },
    recentPosts: "最近更新",
    viewAllPosts: "查看所有文章",
  },

  // Post
  post: {
    views: "次阅读",
    tableOfContents: "目录",
    backToTop: "返回顶部",
    previousPost: "上一篇",
    nextPost: "下一篇",
    relatedPosts: "继续阅读",
    editPost: "建议修改",
    listTitle: "所有文章",
    listDescription: "最近发布或更新的文章排在前面。",
  },

  // Archives page
  archives: {
    onePost: "{{count}} 篇",
    manyPosts: "{{count}} 篇",
    title: "文章归档",
    description: "按首次发表时间排列。",
  },

  // Search
  search: {
    title: "搜索",
    placeholder: "输入关键词",
    metaDescription:
      "搜索 Gaazeon 写过的文章，翻找工具笔记、读书感想和日常记录。",
    clearSearch: "清空搜索",
    loadMore: "显示更多文章",
    zeroResults: "没有找到相关文章，换个关键词试试。",
    oneResult: "找到 [COUNT] 篇文章",
    manyResults: "找到 [COUNT] 篇文章",
    searching: "正在搜索…",
    errorSearch: "暂时无法搜索，请稍后重试。",
    sections: "相关章节",
  },

  // Tags
  tags: {
    title: "标签",
    allTags: "所有标签",
    description: "按主题浏览 Gaazeon 的文章，从工具与技术到投资和随笔。",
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
      description: "这一页可能搬走了。还记得标题里的几个字吗？",
      search: "搜索文章",
      backHome: "返回首页",
    },
  },
};
