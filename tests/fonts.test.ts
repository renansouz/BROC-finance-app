import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("fonts", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  const fonts = readFileSync("src/app/fonts.ts", "utf8");

  it("nothing imports next/font/google", () => {
    expect(layout).not.toContain("next/font/google");
    expect(fonts).not.toContain("next/font/google");
  });

  it("the layout uses the three font families", () => {
    for (const name of ["sans.variable", "mono.variable", "display.variable"]) {
      expect(layout).toContain(name);
    }
  });
});
