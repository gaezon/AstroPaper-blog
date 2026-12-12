import satori from "satori";
import { SITE } from "@/config";
import loadGoogleFonts, { loadSerifFonts } from "../loadGoogleFont";
import {
  createPostFooter,
  createOgFrame,
  DISPLAY_FONT,
  DESCENDER_SAFE_LINE_HEIGHT,
  OG_ACCENT,
  OG_INK,
} from "./shared";

export const TITLE_PADDING_BOTTOM = "12px";

const BLOG_NAME = "Gaazeon’s Blog";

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

export const getTitleFontSize = titleText => {
  const len = titleText.length;
  if (len > 80) return 36;
  if (len > 60) return 40;
  if (len > 40) return 46;
  return 54;
};

export function createPostTitle(titleText, _locale, computedSize) {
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
        fontFamily: DISPLAY_FONT,
      },
      children: titleText,
    },
  };
}

// A short pen stroke beneath the title.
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
  return createOgFrame([
    {
      type: "span",
      props: {
        style: {
          fontFamily: DISPLAY_FONT,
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
          createPostTitle(titleText, locale, getTitleFontSize(titleText)),
          ACCENT_STROKE,
        ],
      },
    },
    createPostFooter(authorText, siteNameText),
  ]);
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
      width: 1200,
      height: 630,
      embedFont: true,
      fonts: [...serifFonts, ...sansFonts],
    }
  );
  return injectTitleMetadata(svg, titleText);
};
