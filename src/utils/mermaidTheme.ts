/**
 * Mermaid theme configuration utilities
 * Provides type definitions and factory functions for Mermaid diagram theming
 */

/**
 * Mermaid theme variables interface
 * Defines the color scheme and styling options for Mermaid diagrams
 */
export interface MermaidThemeVariables {
  background: string;
  primaryColor: string;
  secondaryColor: string;
  primaryTextColor: string;
  secondaryTextColor: string;
  primaryBorderColor: string;
  lineColor: string;
  clusterBkg: string;
  clusterBorder: string;
  edgeLabelBackground: string;
  noteBorderColor: string;
  titleColor: string;
  tertiaryColor: string;
  noteBkgColor: string;
  noteTextColor: string;
  fontFamily: string;
  cScale0: string;
  cScale1: string;
  cScale2: string;
  cScale3: string;
  cScale4: string;
  cScale5: string;
  cScaleLabel0: string;
  cScaleLabel1: string;
  cScaleLabel2: string;
  cScaleLabel3: string;
  cScaleLabel4: string;
  cScaleLabel5: string;
}

/** Shared font family configuration across all themes */
export const SHARED_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

export type MermaidThemeMode = "light" | "dark";

export interface MermaidDiagramConfig {
  theme: "base";
  look: "classic";
  themeCSS: string;
  flowchart: {
    padding: number;
    nodeSpacing: number;
    rankSpacing: number;
    look: "classic";
    curve: "basis";
    wrappingWidth: number;
  };
  themeVariables: MermaidThemeVariables;
}

/**
 * Creates a complete theme variables object with the specified colors
 * @param colors - Color palette without fontFamily
 * @returns Complete theme variables object with fontFamily applied
 */
export function createThemeVariables(
  colors: Omit<MermaidThemeVariables, "fontFamily">
): MermaidThemeVariables {
  return {
    ...colors,
    fontFamily: SHARED_FONT_FAMILY,
  };
}

/**
 * Creates the full Mermaid initialization config shared by both build-time
 * and client-side pipelines, including the styles embedded in standalone SVG images.
 */
export function createMermaidConfig(
  theme: MermaidThemeMode
): MermaidDiagramConfig {
  const dark = theme === "dark";
  const colors = dark ? darkThemeColors : lightThemeColors;
  const accent = dark ? "#ff9147" : "#006cac";
  return {
    theme: "base",
    themeCSS: `
      .node rect.basic { rx: 8px; ry: 8px; }
      .cluster rect { rx: 12px; ry: 12px; }
      .cluster-label span, .cluster-label p, .nodeLabel strong { color: ${accent}; font-weight: 600; }
      .edgeLabel { font-size: 14px; }
      .milestone rect.basic { fill: none; stroke: none; }
      .milestone .label div { max-width: 350px !important; }
      .milestone strong {
        font: 600 21px/1.7 Georgia, "Songti SC", "Noto Serif CJK SC", serif;
      }
    `,
    look: "classic",
    flowchart: {
      look: "classic",
      curve: "basis",
      padding: 10,
      nodeSpacing: 20,
      rankSpacing: 36,
      wrappingWidth: 224,
    },
    themeVariables: createThemeVariables(colors),
  };
}

/**
 * Dark theme color palette for Mermaid diagrams
 */
export const darkThemeColors: Omit<MermaidThemeVariables, "fontFamily"> = {
  background: "transparent",
  primaryColor: "#2d3548",
  secondaryColor: "#343f60",
  primaryTextColor: "#eaedf3",
  secondaryTextColor: "#eaedf3",
  primaryBorderColor: "#586379",
  lineColor: "#9ca9c0",
  clusterBkg: "#272f40",
  clusterBorder: "#434e64",
  edgeLabelBackground: "#212737",
  noteBorderColor: "#a87551",
  titleColor: "#eaedf3",
  tertiaryColor: "#2d3548",
  noteBkgColor: "#40332e",
  noteTextColor: "#eaedf3",
  cScale0: "#2d3548",
  cScale1: "#343f60",
  cScale2: "#2d3548",
  cScale3: "#343f60",
  cScale4: "#2d3548",
  cScale5: "#343f60",
  cScaleLabel0: "#eaedf3",
  cScaleLabel1: "#eaedf3",
  cScaleLabel2: "#eaedf3",
  cScaleLabel3: "#eaedf3",
  cScaleLabel4: "#eaedf3",
  cScaleLabel5: "#eaedf3",
};

/**
 * Light theme color palette for Mermaid diagrams
 */
export const lightThemeColors: Omit<MermaidThemeVariables, "fontFamily"> = {
  background: "transparent",
  primaryColor: "#faf9f6",
  secondaryColor: "#edf4f8",
  primaryTextColor: "#282728",
  secondaryTextColor: "#282728",
  primaryBorderColor: "#c9c8c3",
  lineColor: "#74777c",
  clusterBkg: "#f4f3ef",
  clusterBorder: "#e1dfd7",
  edgeLabelBackground: "#fdfdfd",
  noteBorderColor: "#9bbcd1",
  titleColor: "#282728",
  tertiaryColor: "#ffffff",
  noteBkgColor: "#edf4f8",
  noteTextColor: "#282728",
  cScale0: "#faf9f6",
  cScale1: "#edf4f8",
  cScale2: "#ffffff",
  cScale3: "#faf9f6",
  cScale4: "#edf4f8",
  cScale5: "#ffffff",
  cScaleLabel0: "#282728",
  cScaleLabel1: "#282728",
  cScaleLabel2: "#282728",
  cScaleLabel3: "#282728",
  cScaleLabel4: "#282728",
  cScaleLabel5: "#282728",
};
