import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssVarName, palette } from "@/design/tokens";

const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();
const marker = ".dark {";
const split = css.indexOf(marker);
const lightPart = css.slice(0, split);
const darkPart = css.slice(split);

const keys = Object.keys(palette.light) as (keyof typeof palette.light)[];

describe("globals.css segue a paleta", () => {
  it("o app é claro mesmo com o sistema no escuro (S-72)", () => {
    expect(css).not.toContain("prefers-color-scheme: dark");
    expect(css).toContain("color-scheme: light;");
  });

  it("tem o bloco do modo escuro depois do claro", () => {
    expect(split).toBeGreaterThan(0);
  });

  // Um teste por modo: se faltar cor, a lista mostra exatamente quais.
  it.each([
    ["claro", lightPart, palette.light],
    ["escuro", darkPart, palette.dark],
  ] as const)("modo %s declara toda a paleta", (_, part, colors) => {
    const missing = keys.filter(
      (k) => !part.includes(`${cssVarName(k)}: ${colors[k]};`),
    );
    expect(missing).toEqual([]);
  });
});
