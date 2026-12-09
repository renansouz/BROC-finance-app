import { describe, expect, it } from "vitest";
import { parseIncome, parseIncomeReceive } from "@/modules/finance/forms";

const P = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
function form(base: Record<string, string>, over: Record<string, string> = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...over })) f.set(k, v);
  return f;
}
const income = {
  name: "Salário",
  amount: "5.000,00",
  belongsTo: "me",
  receiveDay: "5",
  startMonth: "2026-12",
  endMonth: "",
};

describe("parseIncome", () => {
  it("reads a Brazilian amount, day and months", () => {
    expect(parseIncome(form(income))).toEqual({
      ok: true,
      data: {
        name: "Salário",
        amountMinor: 500_000,
        belongsTo: "me",
        receiveDay: 5,
        startMonth: "2026-12",
      },
    });
  });

  it.each([
    ["name", " ", "income.name"],
    ["amount", "0", "income.amount"],
    ["belongsTo", "x", "income.invalid"],
    ["receiveDay", "0", "income.day"],
    ["receiveDay", "32", "income.day"],
    ["startMonth", "2026-13", "income.month"],
    ["endMonth", "2026-11", "income.month"],
  ])("rejects %s=%j with %s", (field, value, code) => {
    const r = parseIncome(form(income, { [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});

describe("parseIncomeReceive", () => {
  const ok = { plannedId: P, amount: "5.100,00", receivedDate: "2026-12-05" };
  it("reads amount and date", () => {
    expect(parseIncomeReceive(form(ok))).toEqual({
      ok: true,
      data: { plannedId: P, amountMinor: 510_000, receivedDate: "2026-12-05" },
    });
  });
  it("rejects zero amount, impossible date and invalid id", () => {
    expect(parseIncomeReceive(form(ok, { amount: "0" })).ok).toBe(false);
    expect(
      parseIncomeReceive(form(ok, { receivedDate: "2026-02-31" })).ok,
    ).toBe(false);
    expect(parseIncomeReceive(form(ok, { plannedId: "x" })).ok).toBe(false);
  });
});
