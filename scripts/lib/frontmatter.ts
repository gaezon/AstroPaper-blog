import YAML from "yaml";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export interface ParsedMarkdownFile {
  data: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
}

export function parseMarkdownFrontmatter(content: string): ParsedMarkdownFile {
  const match = content.match(FRONTMATTER_RE);
  if (!match) {
    return { data: {}, body: content, hasFrontmatter: false };
  }

  const parsed = YAML.parse(match[1]);
  const data =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};

  return {
    data,
    body: content.slice(match[0].length),
    hasFrontmatter: true,
  };
}
