import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Fontes servidas do próprio projeto: o build não depende do Google Fonts.
describe("fontes", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  const fonts = readFileSync("src/app/fonts.ts", "utf8");

  it("nada importa next/font/google", () => {
    expect(layout).not.toContain("next/font/google");
    expect(fonts).not.toContain("next/font/google");
  });

  it("o layout usa as três famílias", () => {
    for (const name of ["sans.variable", "mono.variable", "display.variable"]) {
      expect(layout).toContain(name);
    }
  });
});
