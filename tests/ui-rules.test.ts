import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("global visual rules", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  it("clickable buttons and options show the pointer cursor", () => {
    expect(css).toMatch(/button:not\(:disabled\)[\s\S]*cursor: pointer/);
    expect(css).toMatch(/label:has\(> input\[type="radio"\]\)/);
  });
});
