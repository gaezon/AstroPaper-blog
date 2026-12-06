export interface Site {
  website: string;
  author: string;
  desc: string;
  descEn?: string; // English site description
  profile?: string;
  title: string;
  titleEn?: string; // English site title
  ogImage?: string;
  lightAndDarkMode: boolean;
  postPerIndex: number;
  postPerPage: number;
  scheduledPostMargin: number;
  showArchives: boolean;
  showBackButton: boolean;
  /** Show the post table of contents (side list / floating popover). */
  showToc: boolean;
  editPost: {
    enabled: boolean;
    url: string;
  };
  dynamicOgImage: boolean;
  timezone: string;
}
