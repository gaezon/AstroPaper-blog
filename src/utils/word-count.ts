const FENCED_CODE_BLOCK_RE = /```[\s\S]*?```|~~~[\s\S]*?~~~/g;
const INLINE_CODE_RE = /`([^`]*)`/g;
const IMAGE_LINK_RE = /!\[([^\]]*)\]\([^)]*\)/g;
const MARKDOWN_LINK_RE = /\[([^\]]+)\]\([^)]*\)/g;
const HTML_TAG_RE = /<[^>]+>/g;
const URL_RE = /https?:\/\/\S+/g;
const CJK_CHAR_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const LATIN_WORD_RE = /[A-Za-z0-9]+(?:[-'.][A-Za-z0-9]+)*/g;

/**
 * Estimate readable word count for mixed Chinese/English Markdown articles.
 * Counts each CJK character as 1 word and each Latin/numeric token as 1 word.
 */
export function countArticleWords(markdownBody?: string): number {
  if (!markdownBody) return 0;

  const cleaned = markdownBody
    .replace(FENCED_CODE_BLOCK_RE, " ")
    .replace(INLINE_CODE_RE, " $1 ")
    .replace(IMAGE_LINK_RE, " $1 ")
    .replace(MARKDOWN_LINK_RE, " $1 ")
    .replace(HTML_TAG_RE, " ")
    .replace(URL_RE, " ");

  const cjkMatches = cleaned.match(CJK_CHAR_RE);
  const withoutCjk = cleaned.replace(CJK_CHAR_RE, " ");
  const latinMatches = withoutCjk.match(LATIN_WORD_RE);

  return (cjkMatches?.length ?? 0) + (latinMatches?.length ?? 0);
}
