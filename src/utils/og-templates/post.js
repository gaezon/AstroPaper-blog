import fs from "node:fs";
import path from "node:path";
import satori from "satori";
import { SITE } from "@/config";
import loadGoogleFonts, { loadSerifFonts } from "../loadGoogleFont";
import {
  createPostFooter,
  DESCENDER_SAFE_LINE_HEIGHT,
  OG_ACCENT,
  OG_INK,
} from "./shared";

export const TITLE_PADDING_BOTTOM = "12px";

// Serif display faces first (loaded as Google Fonts subsets), then the sans
// faces that always load, so a failed serif fetch still renders every glyph.
const FONT_CONFIG = {
  "zh-CN": "Newsreader, Noto Serif SC, IBM Plex Sans, Noto Sans SC",
  en: "Newsreader, Noto Serif SC, Noto Sans, IBM Plex Sans",
  default: "Newsreader, Noto Serif SC, Noto Sans, IBM Plex Sans",
};

const CARD = { width: 1200, height: 630 };
const PANEL = { left: 852, top: 44, width: 304, height: 542, radius: 18 };
const CONTENT = { left: 84, top: 64, bottom: 58, width: 700 };
const BLOG_NAME = "Gaazeon\u2019s Blog";

let panelDataUri;
const getPanelDataUri = () => {
  panelDataUri ??= `data:image/png;base64,${fs
    .readFileSync(path.resolve(process.cwd(), "assets/og/post-panel.png"))
    .toString("base64")}`;
  return panelDataUri;
};

const normalizeOgText = value =>
  (value ?? "")
    .replace(/[\u00A0\u202F\u2009\u200A\u2002\u2003\u2005]/g, " ")
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "\u002D")
    .replace(/[\uFE00-\uFE0F]/g, "");

const escapeSvgText = value =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const injectTitleMetadata = (svg, title) => {
  if (!title) return svg;
  const metadata = `<metadata>${escapeSvgText(title)}</metadata>`;
  return svg.includes("</svg>")
    ? svg.replace("</svg>", `${metadata}</svg>`)
    : `${svg}${metadata}`;
};

export const getFontFamily = locale => {
  if (!locale) return FONT_CONFIG.default;
  const rawLocale = locale.toString();
  if (FONT_CONFIG[rawLocale]) {
    return FONT_CONFIG[rawLocale];
  }
  const normalized = rawLocale.toLowerCase();
  if (FONT_CONFIG[normalized]) {
    return FONT_CONFIG[normalized];
  }
  if (normalized.startsWith("en")) {
    return FONT_CONFIG.en;
  }
  return FONT_CONFIG.default;
};

export const getTitleFontSize = titleText => {
  const len = titleText.length;
  if (len > 80) return 36;
  if (len > 60) return 40;
  if (len > 40) return 46;
  return 54;
};

export function createPostTitle(titleText, locale, computedSize) {
  return {
    type: "p",
    props: {
      style: {
        margin: 0,
        fontSize: computedSize,
        fontWeight: 600,
        color: OG_INK,
        lineHeight: DESCENDER_SAFE_LINE_HEIGHT,
        letterSpacing: "-0.005em",
        paddingBottom: TITLE_PADDING_BOTTOM,
        // Font sizing keeps real titles within five lines; clamp as a backstop.
        display: "block",
        lineClamp: 5,
        fontFamily: getFontFamily(locale),
      },
      children: titleText,
    },
  };
}

// Hand-drawn wave shared with the site share card.
const ACCENT_STROKE = {
  type: "svg",
  props: {
    width: 120,
    height: 14,
    viewBox: "0 0 132 14",
    fill: "none",
    style: { marginTop: 18 },
    children: {
      type: "path",
      props: {
        d: "M2 9.5C18 4.5 31 4 46 7.2S78 11.6 95 6.4S121 3.2 130 5.8",
        stroke: OG_ACCENT,
        strokeWidth: 3.2,
        strokeLinecap: "round",
      },
    },
  },
};

function createPostCard({ titleText, authorText, siteNameText, locale }) {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        position: "relative",
        width: "100%",
        height: "100%",
        background: "#fdfdfd",
      },
      children: [
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              left: CONTENT.left,
              top: CONTENT.top,
              bottom: CONTENT.bottom,
              width: CONTENT.width,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            },
            children: [
              {
                type: "span",
                props: {
                  style: {
                    fontFamily: getFontFamily("en"),
                    fontSize: 26,
                    fontWeight: 500,
                    color: OG_INK,
                    lineHeight: DESCENDER_SAFE_LINE_HEIGHT,
                  },
                  children: BLOG_NAME,
                },
              },
              {
                type: "div",
                props: {
                  style: { display: "flex", flexDirection: "column" },
                  children: [
                    createPostTitle(
                      titleText,
                      locale,
                      getTitleFontSize(titleText)
                    ),
                    ACCENT_STROKE,
                  ],
                },
              },
              createPostFooter(authorText, siteNameText),
            ],
          },
        },
        {
          type: "img",
          props: {
            src: getPanelDataUri(),
            width: PANEL.width,
            height: PANEL.height,
            style: {
              position: "absolute",
              left: PANEL.left,
              top: PANEL.top,
              borderRadius: PANEL.radius,
            },
          },
        },
      ],
    },
  };
}

export default async post => {
  const locale = (post?.data?.locale || "zh-CN").toString();

  const titleText = normalizeOgText(post?.data?.title);
  const authorText = normalizeOgText(post?.data?.author);
  const siteNameText = new URL(SITE.website).hostname;

  const [sansFonts, serifFonts] = await Promise.all([
    loadGoogleFonts(titleText + authorText + siteNameText + "\u00b7"),
    loadSerifFonts(titleText + BLOG_NAME),
  ]);

  const svg = await satori(
    createPostCard({ titleText, authorText, siteNameText, locale }),
    {
      ...CARD,
      embedFont: true,
      fonts: [...serifFonts, ...sansFonts],
    }
  );
  return injectTitleMetadata(svg, titleText);
};
