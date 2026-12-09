import { describe, expect, it } from "vitest";
import { dayLabel, monthName } from "@/lib/day-label";
import { parseExpense } from "@/modules/finance/forms";

const ids = {
  cat: "0193a3a0-0000-7000-8000-000000000001",
  pix: "0193a3a0-0000-7000-8000-000000000002",
  key: "0193a3a0-0000-7000-8000-000000000003",
};
const form = (over: Record<string, string> = {}) => {
  const f = new FormData();
  const data = {
    amount: "23,90",
    categoryId: ids.cat,
    instrumentId: ids.pix,
    belongsTo: "shared",
    purchaseDate: "2026-12-04",
    description: "",
    key: ids.key,
    ...over,
  };
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};

describe("parseExpense", () => {
  it("converts the amount to cents and drops an empty description", () => {
    expect(parseExpense(form())).toEqual({
      ok: true,
      data: {
        amountMinor: 2390,
        categoryId: ids.cat,
        instrumentId: ids.pix,
        belongsTo: "shared",
        purchaseDate: "2026-12-04",
        installments: 1,
        key: ids.key,
      },
    });
  });

  it("installments: missing means paid in full; 1 to 60 is valid; anything else is rejected", () => {
    const n = (v?: string) => {
      const r = parseExpense(form(v === undefined ? {} : { installments: v }));
      return r.ok ? r.data.installments : r.fieldErrors.installments;
    };
    expect(n()).toBe(1);
    expect(n("1")).toBe(1);
    expect(n("6")).toBe(6);
    expect(n("60")).toBe(60);
    for (const bad of ["0", "-2", "61", "2,5", "abc", ""]) {
      expect(n(bad)).toBe("expense.installments");
    }
  });

  it.each([
    ["1.234,56", 123456],
    ["R$ 7", 700],
    ["0,05", 5],
    ["1234,56", 123456],
  ])("amount %s becomes %i cents", (amount, cents) => {
    const r = parseExpense(form({ amount }));
    expect(r.ok && r.data.amountMinor).toBe(cents);
  });

  it.each([
    ["vazio", { amount: "" }, "amount", "expense.amount"],
    ["zero", { amount: "0,00" }, "amount", "expense.amount"],
    ["texto", { amount: "abc" }, "amount", "expense.amount"],
    ["sem categoria", { categoryId: "" }, "categoryId", "expense.category"],
    ["sem meio", { instrumentId: "x" }, "instrumentId", "expense.method"],
    [
      "de quem é inventado",
      { belongsTo: "Ana" },
      "belongsTo",
      "expense.invalid",
    ],
    [
      "data impossível",
      { purchaseDate: "2026-02-30" },
      "purchaseDate",
      "expense.date",
    ],
    [
      "descrição longa",
      { description: "a".repeat(141) },
      "description",
      "expense.description",
    ],
  ] as const)("%s", (_, over, field, code) => {
    const r = parseExpense(form(over));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors[field]).toBe(code);
  });

  it("accepts belongs-to as a person id and 'me'", () => {
    expect(parseExpense(form({ belongsTo: "me" })).ok).toBe(true);
    expect(parseExpense(form({ belongsTo: ids.cat })).ok).toBe(true);
  });
});

describe("dayLabel and monthName", () => {
  const words = { today: "Hoje", yesterday: "Ontem" };
  it("today, yesterday (across a month change too) and other days", () => {
    expect(dayLabel("2026-12-04", "2026-12-04", "pt-BR", words)).toBe("Hoje");
    expect(dayLabel("2026-11-30", "2026-12-01", "pt-BR", words)).toBe("Ontem");
    expect(dayLabel("2026-12-01", "2026-12-04", "pt-BR", words)).toMatch(
      /1.*dez/,
    );
  });
  it("month name", () => {
    expect(monthName("2026-12", "pt-BR")).toBe("dezembro");
  });
});
