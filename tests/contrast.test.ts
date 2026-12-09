import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { type ColorTokens, palette } from "@/ui/tokens";

const MODES = ["light", "dark"] as const;

const TEXT_PAIRS: [keyof ColorTokens, keyof ColorTokens][] = [
  ["ink", "bg"],
  ["ink", "surface"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["primary", "bg"],
  ["primary", "surface"],
  ["onPrimary", "primary"],
  ["onAccent", "accent"],
  ["income", "bg"],
  ["income", "surface"],
  ["danger", "bg"],
  ["danger", "surface"],
  ["warning", "bg"],
  ["warning", "surface"],
  ["onBenefit", "benefit"],
];

describe("contrastRatio", () => {
  it("black on white is 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it("a color against itself is 1", () => {
    expect(contrastRatio("#1f7a4d", "#1f7a4d")).toBeCloseTo(1, 5);
  });

  it("color order doesn't change the result", () => {
    expect(contrastRatio("#14231b", "#f6f3ea")).toBeCloseTo(
      contrastRatio("#f6f3ea", "#14231b"),
      10,
    );
  });

  it("rejects a color that isn't #rrggbb", () => {
    expect(() => contrastRatio("verde", "#ffffff")).toThrow(RangeError);
  });
});

describe("palette", () => {
  it.each(MODES)("every %s mode color is #rrggbb", (mode) => {
    for (const value of Object.values(palette[mode])) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe.each(MODES)("text contrast in %s mode", (mode) => {
  it.each(TEXT_PAIRS)("%s on %s passes 4.5", (fg, bg) => {
    const colors = palette[mode];
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
