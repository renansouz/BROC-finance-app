import { describe, expect, it } from "vitest";

describe("ambiente de testes", () => {
  it("soma centavos inteiros sem erro de ponto flutuante", () => {
    expect(10 + 20).toBe(30);
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(10 + 20 === 30).toBe(true);
  });
});
