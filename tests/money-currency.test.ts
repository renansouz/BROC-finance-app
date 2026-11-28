import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  currencyMinorDigits,
  formatBRL,
  formatMoney,
  parseMoneyInput,
} from "@/lib/money";

const NBSP = "\u00a0";
const MAX = Number.MAX_SAFE_INTEGER;

const br = { currency: "BRL", locale: "pt-BR" };
const us = { currency: "USD", locale: "en-US" };
const jp = { currency: "JPY", locale: "en-US" };
const kw = { currency: "KWD", locale: "en-US" };

const pairs = [
  br,
  us,
  jp,
  kw,
  { currency: "USD", locale: "pt-BR" },
  { currency: "EUR", locale: "de-DE" },
];

describe("currencyMinorDigits", () => {
  it.each([
    ["BRL", 2],
    ["USD", 2],
    ["EUR", 2],
    ["JPY", 0],
    ["KWD", 3],
    ["brl", 2],
  ])("%s tem %i casas", (currency, digits) => {
    expect(currencyMinorDigits(currency as string)).toBe(digits);
  });

  it.each(["", "US", "REAL1"])("código inválido %j", (code) => {
    expect(() => currencyMinorDigits(code)).toThrow(RangeError);
  });
});

describe("formatMoney", () => {
  it.each([
    [24590, br, `R$${NBSP}245,90`],
    [-5, br, `-R$${NBSP}0,05`],
    [123456789, br, `R$${NBSP}1.234.567,89`],
    [123456, us, "$1,234.56"],
    [-5, us, "-$0.05"],
  ])("%i em %j vira %j", (minor, options, expected) => {
    expect(formatMoney(minor as number, options as typeof br)).toBe(expected);
  });

  it("moeda sem casas não mostra decimais", () => {
    const text = formatMoney(1235, jp);
    expect(text).toContain("1,235");
    expect(text).not.toContain(".");
  });

  it("moeda com 3 casas mostra 3 decimais", () => {
    expect(formatMoney(1234567, kw)).toContain("1,234.567");
  });

  it("idioma e moeda são independentes", () => {
    expect(formatMoney(123456, { currency: "BRL", locale: "en-US" })).toContain(
      "1,234.56",
    );
    expect(formatMoney(123456, { currency: "USD", locale: "pt-BR" })).toContain(
      "1.234,56",
    );
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60])(
    "rejeita %s",
    (value) => {
      expect(() => formatMoney(value, br)).toThrow(RangeError);
    },
  );

  it("formatBRL é formatMoney em BRL e pt-BR", () => {
    fc.assert(
      fc.property(fc.integer({ min: -MAX, max: MAX }), (cents) => {
        expect(formatBRL(cents)).toBe(formatMoney(cents, br));
      }),
    );
  });
});

describe("parseMoneyInput com moeda e idioma", () => {
  it("sem opções vale BRL e pt-BR", () => {
    expect(parseMoneyInput("245,90")).toEqual({ ok: true, cents: 24590 });
    expect(parseMoneyInput("245.90")).toEqual({ ok: false, reason: "invalid" });
  });

  it.each([
    ["1,234.56", 123456],
    ["$1,234.56", 123456],
    ["1234.5", 123450],
    ["1234", 123400],
    ["0.05", 5],
    [" 12.30 ", 1230],
  ])("en-US USD: %j", (input, cents) => {
    expect(parseMoneyInput(input, us)).toEqual({ ok: true, cents });
  });

  it.each([
    "245,90",
    "1.234,56",
    "1,23",
    "12,34,567",
    "1.2.3",
    "1,234.567",
    "-5",
    "abc",
  ])("en-US USD rejeita %j", (input) => {
    expect(parseMoneyInput(input, us)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it.each([
    ["1,235", 1235],
    ["1235", 1235],
  ])("JPY sem casas: %j", (input, cents) => {
    expect(parseMoneyInput(input, jp)).toEqual({ ok: true, cents });
  });

  it.each(["1,235.5", "1,235.00", "1.235"])(
    "JPY rejeita fração %j",
    (input) => {
      expect(parseMoneyInput(input, jp)).toEqual({
        ok: false,
        reason: "invalid",
      });
    },
  );

  it.each([
    ["1.234", 1234],
    ["1.5", 1500],
    ["12", 12000],
    ["1,234.567", 1234567],
  ])("KWD com 3 casas: %j", (input, cents) => {
    expect(parseMoneyInput(input, kw)).toEqual({ ok: true, cents });
  });

  it("KWD rejeita 4 casas", () => {
    expect(parseMoneyInput("1.2345", kw)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("outra moeda no idioma pt-BR e outro idioma com símbolo no fim", () => {
    const usd = { currency: "USD", locale: "pt-BR" };
    const eur = { currency: "EUR", locale: "de-DE" };
    expect(parseMoneyInput("1.234,56", usd)).toEqual({
      ok: true,
      cents: 123456,
    });
    expect(parseMoneyInput(`1.234,56${NBSP}€`, eur)).toEqual({
      ok: true,
      cents: 123456,
    });
  });

  it("vazio e teto", () => {
    expect(parseMoneyInput("   ", us)).toEqual({ ok: false, reason: "empty" });
    expect(parseMoneyInput("9,007,199,254,740,991", jp)).toEqual({
      ok: true,
      cents: MAX,
    });
    expect(parseMoneyInput("9,007,199,254,740,992", jp)).toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("moeda inválida é erro de programação", () => {
    expect(() =>
      parseMoneyInput("1", { currency: "US", locale: "en-US" }),
    ).toThrow(RangeError);
  });
});

describe("propriedades com moeda e idioma", () => {
  it("ler o que foi formatado devolve os mesmos valores", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...pairs),
        fc.integer({ min: 0, max: MAX }),
        (options, minor) => {
          const text = formatMoney(minor, options);
          expect(parseMoneyInput(text, options)).toEqual({
            ok: true,
            cents: minor,
          });
        },
      ),
    );
  });

  it("inteiro digitado vira inteiro vezes 10 elevado às casas da moeda", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...pairs),
        fc.integer({ min: 0, max: 1_000_000_000 }),
        (options, whole) => {
          const factor = 10 ** currencyMinorDigits(options.currency);
          expect(parseMoneyInput(String(whole), options)).toEqual({
            ok: true,
            cents: whole * factor,
          });
        },
      ),
    );
  });
});
