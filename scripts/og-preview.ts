import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs/promises";
import path from "node:path";
import { SITE } from "../src/config";
import postOgImage from "../src/utils/og-templates/post.js";

async function main() {
  const [titleArg, localeArg = "zh-CN", authorArg = SITE.author] =
    process.argv.slice(2);
  const title = titleArg ?? "Preview: Newsreader & Noto Serif SC 渲染测试";

  const svg = await postOgImage({
    data: {
      title,
      author: authorArg,
      locale: localeArg,
    },
  });
  const png = new Resvg(svg).render().asPng();

  const outDir = path.resolve(process.cwd(), "tmp");
  const outPath = path.join(outDir, `og-preview-${localeArg}.png`);
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(outPath, png);
  console.log(`OG preview written to: ${outPath}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
