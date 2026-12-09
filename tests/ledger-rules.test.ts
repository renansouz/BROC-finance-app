import { describe, expect, it } from "vitest";
import {
  type BalanceRow,
  checkBenefitRules,
  classifyMovement,
  computeAvailability,
} from "@/modules/finance/ledger/rules";

const vr = { type: "benefit", restricted: true } as const;
const checking = { type: "checking", restricted: false } as const;

describe("FR-17: household boundary", () => {
  it("Pix between household accounts is a transfer", () => {
    expect(classifyMovement("house", "house")).toBe("transfer");
  });

  it("Pix to someone outside the household is an expense", () => {
    expect(classifyMovement("house", "outside")).toBe("expense");
  });

  it("Pix received from outside is income", () => {
    expect(classifyMovement("outside", "house")).toBe("income");
  });

  it("a movement with no side in the household isn't the household's", () => {
    expect(() => classifyMovement("outside", "outside")).toThrow(RangeError);
  });
});

describe("FR-18: benefit (VR) account", () => {
  it("the monthly VR top-up is benefit_credit", () => {
    expect(checkBenefitRules(vr, "benefit_credit")).toEqual({ ok: true });
  });

  it("VR rejects salary, generic income and cashback", () => {
    for (const kind of ["salary", "income", "cashback"] as const) {
      expect(checkBenefitRules(vr, kind)).toEqual({
        ok: false,
        code: "benefit_kind_not_allowed",
      });
    }
  });

  it("VR accepts expenses in any category or none", () => {
    expect(checkBenefitRules(vr, "expense")).toEqual({ ok: true });
  });

  it("benefit_credit only exists on a benefit account", () => {
    expect(checkBenefitRules(checking, "benefit_credit")).toEqual({
      ok: false,
      code: "benefit_credit_requires_benefit_account",
    });
  });

  it("a regular account accepts expenses in any category", () => {
    expect(checkBenefitRules(checking, "expense")).toEqual({
      ok: true,
    });
  });
});

describe("FR-19: availability", () => {
  const rows: BalanceRow[] = [
    { type: "checking", restricted: false, balanceMinor: 120000 },
    { type: "savings", restricted: false, balanceMinor: 80000 },
    { type: "benefit", restricted: true, balanceMinor: 45000 },
  ];

  it("free money only sums unrestricted accounts", () => {
    expect(computeAvailability(rows).freeMinor).toBe(200000);
  });

  it("VR balance shows separately", () => {
    expect(computeAvailability(rows).benefitMinor).toBe(45000);
  });

  it("there's never a total adding free money and VR", () => {
    expect(Object.keys(computeAvailability(rows)).sort()).toEqual([
      "benefitMinor",
      "freeMinor",
    ]);
  });

  it("credit card debt isn't free money", () => {
    const withCard: BalanceRow[] = [
      ...rows,
      { type: "credit_liability", restricted: false, balanceMinor: -30000 },
    ];
    expect(computeAvailability(withCard).freeMinor).toBe(200000);
  });

  it("no accounts, everything is zero", () => {
    expect(computeAvailability([])).toEqual({ freeMinor: 0, benefitMinor: 0 });
  });
});
