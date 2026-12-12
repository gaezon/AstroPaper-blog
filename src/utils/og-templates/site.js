import satori from "satori";
import loadGoogleFonts, { loadSerifFonts } from "../loadGoogleFont";
import {
  createOgFrame,
  createFooter,
  DISPLAY_FONT,
  DESCENDER_SAFE_LINE_HEIGHT,
} from "./shared";

export default async ({ title, description, website }) => {
  const hostname = new URL(website).hostname;
  const [sans, serif] = await Promise.all([
    loadGoogleFonts(title + description + website),
    loadSerifFonts(title + description),
  ]);
  const content = {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        flexGrow: 1,
        fontFamily: DISPLAY_FONT,
        lineHeight: DESCENDER_SAFE_LINE_HEIGHT,
      },
      children: [
        {
          type: "div",
          props: {
            style: { fontSize: 84, fontWeight: 600, letterSpacing: "-0.035em" },
            children: title,
          },
        },
        {
          type: "div",
          props: {
            style: { fontSize: 36, marginTop: 20 },
            children: description,
          },
        },
      ],
    },
  };
  return satori(createOgFrame([content, createFooter(hostname)]), {
    width: 1200,
    height: 630,
    embedFont: true,
    fonts: [...serif, ...sans],
  });
};
