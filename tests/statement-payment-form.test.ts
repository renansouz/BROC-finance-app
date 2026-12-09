import { describe, expect, it } from "vitest";
import { parseStatementPayment } from "@/modules/finance/forms";

const A = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const B = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const K = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d";
function form(over: Record<string, string> = {}) {
  const f = new FormData();
  const base: Record<string, string> = {
    cardAccountId: A,
    statementMonth: "2026-12",
    fromAccountId: B,
    amount: "100,00",
    paidDate: "2026-12-18",
    key: K,
    ...over,
  };
  for (const [k, v] of Object.entries(base)) f.set(k, v);
  return f;
}

describe("parseStatementPayment", () => {
  it("reads a Brazilian amount and returns cents", () => {
    const r = parseStatementPayment(form({ amount: "1.234,56" }));
    expect(r).toEqual({
      ok: true,
      data: {
        cardAccountId: A,
        statementMonth: "2026-12",
        fromAccountId: B,
        amountMinor: 123_456,
        paidDate: "2026-12-18",
        key: K,
      },
    });
  });

  it.each([
    ["amount", "0", "statement.amount"],
    ["amount", "abc", "statement.amount"],
    ["paidDate", "2026-02-30", "statement.date"],
    ["fromAccountId", "x", "statement.source"],
    ["statementMonth", "2026-13", "statement.invalid"],
    ["cardAccountId", "", "statement.invalid"],
    ["key", "x", "statement.invalid"],
  ])("rejects %s = %s", (field, value, code) => {
    const r = parseStatementPayment(form({ [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});
