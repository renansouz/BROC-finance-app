import { describe, expect, it } from "vitest";
import { planRefund } from "@/domain/credit/refunds";

const parcelas = [
  { id: "i1", statementMonth: "2026-12" },
  { id: "i2", statementMonth: "2027-01" },
  { id: "i3", statementMonth: "2027-02" },
];
const card = { closingDay: 10, dueDay: 20 };

describe("planRefund: estorno de compra parcelada (F3-09)", () => {
  it("estorno antes do fechamento cancela as parcelas das faturas seguintes", () => {
    const p = planRefund({
      refundDate: "2026-12-06",
      ...card,
      installments: parcelas,
    });
    expect(p.statementMonth).toBe("2026-12");
    expect(p.dueDate).toBe("2026-12-20");
    expect(p.voidIds).toEqual(["i2", "i3"]);
  });

  it("estorno depois do fechamento cai na fatura seguinte e mantém a parcela dela", () => {
    const p = planRefund({
      refundDate: "2026-12-15",
      ...card,
      installments: parcelas,
    });
    expect(p.statementMonth).toBe("2027-01");
    expect(p.voidIds).toEqual(["i3"]);
  });

  it("estorno tarde cancela nada: tudo já foi cobrado", () => {
    const p = planRefund({
      refundDate: "2027-03-01",
      ...card,
      installments: parcelas,
    });
    expect(p.voidIds).toEqual([]);
    expect(p.statementMonth).toBe("2027-03");
  });

  it("à vista não cancela nada, só dá o crédito na fatura do estorno", () => {
    const p = planRefund({
      refundDate: "2026-12-06",
      ...card,
      installments: [],
    });
    expect(p).toEqual({
      statementMonth: "2026-12",
      dueDate: "2026-12-20",
      voidIds: [],
    });
  });

  it("nunca cancela a parcela da própria fatura do estorno", () => {
    const p = planRefund({
      refundDate: "2026-12-10",
      ...card,
      installments: parcelas,
    });
    expect(p.voidIds).not.toContain("i1");
  });
});
