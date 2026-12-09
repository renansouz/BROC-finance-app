import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssVarName, palette } from "@/ui/tokens";

const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();
const marker = ".dark {";
const split = css.indexOf(marker);
const lightPart = css.slice(0, split);
const darkPart = css.slice(split);

const keys = Object.keys(palette.light) as (keyof typeof palette.light)[];

describe("globals.css follows the palette", () => {
  it("the app stays light even with the system in dark mode", () => {
    expect(css).not.toContain("prefers-color-scheme: dark");
    expect(css).toContain("color-scheme: light;");
  });

  it("has the dark block after the light one", () => {
    expect(split).toBeGreaterThan(0);
  });

  it.each([
    ["claro", lightPart, palette.light],
    ["escuro", darkPart, palette.dark],
  ] as const)("%s mode declares the whole palette", (_, part, colors) => {
    const missing = keys.filter(
      (k) => !part.includes(`${cssVarName(k)}: ${colors[k]};`),
    );
    expect(missing).toEqual([]);
  });
});
