import { describe, expect, it } from "vitest";
import {
  type BalanceRow,
  checkBenefitRules,
  classifyMovement,
  computeAvailability,
} from "@/domain/ledger/rules";

const vr = { type: "benefit", restricted: true } as const;
const checking = { type: "checking", restricted: false } as const;
const food = { benefitAllowed: true };
const leisure = { benefitAllowed: false };

describe("FR-17: fronteira da casa", () => {
  it("Pix entre contas da casa é transferência", () => {
    expect(classifyMovement("house", "house")).toBe("transfer");
  });

  it("Pix para quem está fora da casa é despesa", () => {
    expect(classifyMovement("house", "outside")).toBe("expense");
  });

  it("Pix recebido de fora é receita", () => {
    expect(classifyMovement("outside", "house")).toBe("income");
  });

  it("movimento sem nenhuma ponta na casa não é da casa", () => {
    expect(() => classifyMovement("outside", "outside")).toThrow(RangeError);
  });
});

describe("FR-18: conta de benefício (VR)", () => {
  it("o crédito mensal do VR é benefit_credit", () => {
    expect(checkBenefitRules(vr, "benefit_credit", null)).toEqual({ ok: true });
  });

  it("o VR não aceita salário, receita genérica nem cashback", () => {
    for (const kind of ["salary", "income", "cashback"] as const) {
      expect(checkBenefitRules(vr, kind, null)).toEqual({
        ok: false,
        code: "benefit_kind_not_allowed",
      });
    }
  });

  it("o VR aceita despesa em categoria permitida", () => {
    expect(checkBenefitRules(vr, "expense", food)).toEqual({ ok: true });
  });

  it("o VR recusa despesa em categoria não permitida", () => {
    expect(checkBenefitRules(vr, "expense", leisure)).toEqual({
      ok: false,
      code: "benefit_category_not_allowed",
    });
  });

  it("o VR recusa despesa sem categoria", () => {
    expect(checkBenefitRules(vr, "expense", null)).toEqual({
      ok: false,
      code: "benefit_category_not_allowed",
    });
  });

  it("benefit_credit só existe em conta de benefício", () => {
    expect(checkBenefitRules(checking, "benefit_credit", null)).toEqual({
      ok: false,
      code: "benefit_credit_requires_benefit_account",
    });
  });

  it("conta comum aceita despesa em qualquer categoria", () => {
    expect(checkBenefitRules(checking, "expense", leisure)).toEqual({
      ok: true,
    });
  });
});

describe("FR-19: disponibilidade", () => {
  const rows: BalanceRow[] = [
    { type: "checking", restricted: false, balanceMinor: 120000 },
    { type: "savings", restricted: false, balanceMinor: 80000 },
    { type: "benefit", restricted: true, balanceMinor: 45000 },
  ];

  it("o disponível livre soma só contas não restritas", () => {
    expect(computeAvailability(rows).freeMinor).toBe(200000);
  });

  it("o saldo do VR aparece separado", () => {
    expect(computeAvailability(rows).benefitMinor).toBe(45000);
  });

  it("nunca existe um total que some livre e VR", () => {
    expect(Object.keys(computeAvailability(rows)).sort()).toEqual([
      "benefitMinor",
      "freeMinor",
    ]);
  });

  it("a dívida do cartão de crédito não entra no disponível livre", () => {
    const withCard: BalanceRow[] = [
      ...rows,
      { type: "credit_liability", restricted: false, balanceMinor: -30000 },
    ];
    expect(computeAvailability(withCard).freeMinor).toBe(200000);
  });

  it("sem contas, tudo é zero", () => {
    expect(computeAvailability([])).toEqual({ freeMinor: 0, benefitMinor: 0 });
  });
});
