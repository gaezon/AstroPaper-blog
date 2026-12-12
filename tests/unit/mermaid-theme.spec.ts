import { describe, expect, it } from "vitest";
import {
  createMermaidConfig,
  createThemeVariables,
  darkThemeColors,
  lightThemeColors,
  SHARED_FONT_FAMILY,
} from "../../src/utils/mermaidTheme";

describe("mermaidTheme", () => {
  it("injects SHARED_FONT_FAMILY without mutating palette objects", () => {
    for (const palette of [darkThemeColors, lightThemeColors]) {
      const snapshot = { ...palette };
      const theme = createThemeVariables(palette);

      expect(theme.fontFamily).toBe(SHARED_FONT_FAMILY);
      expect(theme).toMatchObject(snapshot);
      expect(palette).toEqual(snapshot);
    }
  });

  it("keeps dark and light palettes structurally aligned without preset fontFamily", () => {
    const darkKeys = Object.keys(darkThemeColors).sort();
    const lightKeys = Object.keys(lightThemeColors).sort();

    expect(darkKeys).toEqual(lightKeys);
    expect("fontFamily" in darkThemeColors).toBe(false);
    expect("fontFamily" in lightThemeColors).toBe(false);

    for (const value of [
      ...Object.values(darkThemeColors),
      ...Object.values(lightThemeColors),
    ]) {
      expect(typeof value).toBe("string");
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("builds classic flat Mermaid config with compact spacing for light and dark", () => {
    const light = createMermaidConfig("light");
    const dark = createMermaidConfig("dark");

    for (const cfg of [light, dark]) {
      expect(cfg.theme).toBe("base");
      expect(cfg.look).toBe("classic");
      expect(cfg.flowchart).toEqual({
        look: "classic",
        curve: "basis",
        padding: 10,
        nodeSpacing: 20,
        rankSpacing: 36,
        wrappingWidth: 224,
      });
    }

    expect(light.themeVariables).toEqual(
      createThemeVariables(lightThemeColors)
    );
    expect(dark.themeVariables).toEqual(createThemeVariables(darkThemeColors));
  });
});
