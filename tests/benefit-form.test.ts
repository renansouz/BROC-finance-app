import { describe, expect, it } from "vitest";
import { parseBenefitCredit } from "@/modules/finance/forms";

const I = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const K = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d";
function form(over: Record<string, string> = {}) {
  const f = new FormData();
  const base = {
    instrumentId: I,
    amount: "800,00",
    date: "2026-12-05",
    key: K,
    ...over,
  };
  for (const [k, v] of Object.entries(base)) f.set(k, v);
  return f;
}

describe("parseBenefitCredit", () => {
  it("reads a Brazilian amount and returns cents", () => {
    expect(parseBenefitCredit(form({ amount: "1.050,50" }))).toEqual({
      ok: true,
      data: {
        instrumentId: I,
        amountMinor: 105_050,
        date: "2026-12-05",
        key: K,
      },
    });
  });
  it.each([
    ["amount", "0", "vr.amount"],
    ["amount", "abc", "vr.amount"],
    ["date", "2026-02-30", "vr.date"],
    ["instrumentId", "x", "vr.invalid"],
    ["key", "x", "vr.invalid"],
  ])("rejects %s = %s", (field, value, code) => {
    const r = parseBenefitCredit(form({ [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});
