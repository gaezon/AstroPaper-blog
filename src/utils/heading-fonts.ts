// Match the unicode-range declarations in global.css for both subsetting and preloading.
export const headingRanges = {
  latin: /[\u0020-\u00ff]/u,
  cjk: /[\u0100-\u{10ffff}]/u,
};
