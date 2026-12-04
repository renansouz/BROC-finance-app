import { describe, expect, it } from "vitest";
import { type ColorTokens, palette } from "@/design/tokens";
import { contrastRatio } from "@/lib/contrast";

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
  it("preto sobre branco é 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it("a mesma cor contra ela mesma é 1", () => {
    expect(contrastRatio("#1f7a4d", "#1f7a4d")).toBeCloseTo(1, 5);
  });

  it("a ordem das cores não muda o resultado", () => {
    expect(contrastRatio("#14231b", "#f6f3ea")).toBeCloseTo(
      contrastRatio("#f6f3ea", "#14231b"),
      10,
    );
  });

  it("recusa cor que não é #rrggbb", () => {
    expect(() => contrastRatio("verde", "#ffffff")).toThrow(RangeError);
  });
});

describe("paleta", () => {
  it.each(MODES)("todas as cores do modo %s são #rrggbb", (mode) => {
    for (const value of Object.values(palette[mode])) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe.each(MODES)("contraste de texto no modo %s", (mode) => {
  it.each(TEXT_PAIRS)("%s sobre %s passa de 4,5", (fg, bg) => {
    const colors = palette[mode];
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
