import { describe, expect, it } from "vitest";
import enMessages from "../../src/i18n/locales/en";
import zhCNMessages from "../../src/i18n/locales/zh-CN";

function collectLeafEntries(
  value: unknown,
  prefix = "",
  out = new Map<string, string>()
): Map<string, string> {
  if (typeof value === "string") {
    out.set(prefix, value);
    return out;
  }

  if (!value || typeof value !== "object") {
    return out;
  }

  for (const [key, child] of Object.entries(value)) {
    collectLeafEntries(child, prefix ? `${prefix}.${key}` : key, out);
  }

  return out;
}

function extractPlaceholders(template: string): string[] {
  return Array.from(template.matchAll(/\{\{(\w+)\}\}/g), m => m[1]).sort();
}

describe("i18n message dictionaries", () => {
  const zhEntries = collectLeafEntries(zhCNMessages);
  const enEntries = collectLeafEntries(enMessages);

  it("keeps zh-CN and en leaf keys in sync", () => {
    expect([...zhEntries.keys()].sort()).toEqual([...enEntries.keys()].sort());
  });

  it("keeps interpolation placeholders identical between zh-CN and en for every key", () => {
    for (const [key, zhValue] of zhEntries) {
      const enValue = enEntries.get(key);
      expect(
        enValue,
        `Missing English translation for key: ${key}`
      ).toBeDefined();
      expect(
        extractPlaceholders(enValue!),
        `Placeholder mismatch for key: ${key}`
      ).toEqual(extractPlaceholders(zhValue));
    }
  });
});
