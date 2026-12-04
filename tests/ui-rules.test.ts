import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("regras visuais globais", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  it("botões e opções clicáveis mostram o cursor de mão", () => {
    expect(css).toMatch(/button:not\(:disabled\)[\s\S]*cursor: pointer/);
    expect(css).toMatch(/label:has\(> input\[type="radio"\]\)/);
  });
});
