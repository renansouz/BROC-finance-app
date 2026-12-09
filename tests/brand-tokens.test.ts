import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { brand } from "@/ui/tokens";

const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();

describe("brand colors", () => {
  it("match the colors sampled from the mascot", () => {
    expect(brand).toEqual({
      forest: "#072718",
      leafDeep: "#0a7a3a",
      leaf: "#1b9c52",
      lime: "#c3e872",
      honey: "#f5b83d",
    });
  });

  it("globals.css declares them all", () => {
    const missing = Object.entries(brand).filter(([key, value]) => {
      const name = `--brand-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
      return !css.includes(`${name}: ${value};`);
    });
    expect(missing).toEqual([]);
  });

  it("lime on forest works for text (4.5 or more)", () => {
    expect(contrastRatio(brand.lime, brand.forest)).toBeGreaterThanOrEqual(4.5);
  });

  it("crown green with white does NOT work for text (fill only)", () => {
    expect(contrastRatio("#ffffff", brand.leaf)).toBeLessThan(4.5);
  });
});
