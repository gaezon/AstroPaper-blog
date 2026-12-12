import type { Site } from "./types";

export const GITHUB_PROFILE_URL = "https://github.com/gaezon";
export const GITHUB_REPOSITORY_URL =
  "https://github.com/gaezon/AstroPaper-blog";

export const SITE: Site = {
  website: "https://blog.gaazeon.com/", // replace this with your deployed domain
  author: "Gaazeon",
  desc: "Gaazeon 的个人博客。写代码，也写生活，记录动手尝试的过程、阅读时的疑问和日常里的所思所感。",
  descEn:
    "Gaazeon's personal blog about code, books, and everyday life. Notes on things I've tried and questions I'm still thinking about.",
  profile: GITHUB_PROFILE_URL,
  title: "Gaazeon's blog.",
  titleEn: "Gaazeon's Blog",
  ogImage: "og.png",
  lightAndDarkMode: true,
  postPerIndex: 4,
  postPerPage: 4,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
  showArchives: true,
  showBackButton: true, // show back button in post detail
  showToc: true, // show table of contents on posts with 2+ h2/h3 headings
  editPost: {
    enabled: false,
    url: `${GITHUB_REPOSITORY_URL}/edit/main/`,
  },
  dynamicOgImage: true,
  timezone: "Asia/Shanghai", // Default global timezone (IANA format) https://en.wikipedia.org/wiki/List_of_tz_database_time_zones
} as const;
