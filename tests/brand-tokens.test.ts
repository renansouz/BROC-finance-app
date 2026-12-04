import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { brand } from "@/design/tokens";
import { contrastRatio } from "@/lib/contrast";

// Cores fixas da marca, amostradas do mascote (2026-12-03). Não mudam com o tema.
const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();

describe("cores da marca", () => {
  it("são as amostradas do mascote", () => {
    expect(brand).toEqual({
      forest: "#072718",
      leafDeep: "#0a7a3a",
      leaf: "#1b9c52",
      lime: "#c3e872",
      honey: "#f5b83d",
    });
  });

  it("globals.css declara todas", () => {
    const missing = Object.entries(brand).filter(([key, value]) => {
      const name = `--brand-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
      return !css.includes(`${name}: ${value};`);
    });
    expect(missing).toEqual([]);
  });

  it("lima sobre floresta serve para texto (4,5 ou mais)", () => {
    expect(contrastRatio(brand.lime, brand.forest)).toBeGreaterThanOrEqual(4.5);
  });

  it("verde da coroa com branco NÃO serve para texto (só preenchimento)", () => {
    expect(contrastRatio("#ffffff", brand.leaf)).toBeLessThan(4.5);
  });
});
