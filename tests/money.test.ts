import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatBRL, parseMoneyInput } from "@/lib/money";

const NBSP = "\u00a0";

describe("parseMoneyInput: entradas válidas", () => {
  it.each([
    ["245,90", 24590],
    ["245,9", 24590],
    ["245", 24500],
    ["0,05", 5],
    ["0", 0],
    ["1234,56", 123456],
    ["1.234,56", 123456],
    ["1.234", 123400],
    ["R$ 245,90", 24590],
    [`R$${NBSP}245,90`, 24590],
    ["  245,90  ", 24590],
    ["90.071.992.547.409,91", Number.MAX_SAFE_INTEGER],
  ])("%s vira %i centavos", (input, cents) => {
    expect(parseMoneyInput(input)).toEqual({ ok: true, cents });
  });
});

describe("parseMoneyInput: entradas rejeitadas", () => {
  it.each(["", "   "])("vazio %j", (input) => {
    expect(parseMoneyInput(input)).toEqual({ ok: false, reason: "empty" });
  });

  it.each([
    "245.90",
    "245.9",
    "1.23",
    "1,234.56",
    "12.34.56",
    "1.2345",
    "245,901",
    "245,",
    ",90",
    "R$",
    "abc",
    "12a",
    "-5",
    "(5)",
    "1 234,56",
    "2e3",
    "1,2,3",
    "1..234",
  ])("ambíguo ou inválido %j", (input) => {
    expect(parseMoneyInput(input)).toEqual({ ok: false, reason: "invalid" });
  });

  it.each(["90.071.992.547.409,92", "99999999999999999999"])(
    "grande demais %j",
    (input) => {
      expect(parseMoneyInput(input)).toEqual({
        ok: false,
        reason: "too_large",
      });
    },
  );
});

describe("formatBRL", () => {
  it.each([
    [24590, `R$${NBSP}245,90`],
    [5, `R$${NBSP}0,05`],
    [0, `R$${NBSP}0,00`],
    [123456, `R$${NBSP}1.234,56`],
    [100000000, `R$${NBSP}1.000.000,00`],
    [-24590, `-R$${NBSP}245,90`],
    [Number.MAX_SAFE_INTEGER, `R$${NBSP}90.071.992.547.409,91`],
  ])("%i vira %s", (cents, texto) => {
    expect(formatBRL(cents)).toBe(texto);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60])(
    "recusa %s (não é inteiro seguro)",
    (cents) => {
      expect(() => formatBRL(cents)).toThrow();
    },
  );
});

describe("propriedades", () => {
  it("ler o que foi formatado devolve os mesmos centavos", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (cents) => {
          expect(parseMoneyInput(formatBRL(cents))).toEqual({
            ok: true,
            cents,
          });
        },
      ),
    );
  });

  it("reais e centavos digitados viram reais vezes 100 mais centavos", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 99 }),
        (reais, centavos) => {
          const texto = `${reais},${String(centavos).padStart(2, "0")}`;
          expect(parseMoneyInput(texto)).toEqual({
            ok: true,
            cents: reais * 100 + centavos,
          });
        },
      ),
    );
  });
});
