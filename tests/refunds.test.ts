import { describe, expect, it } from "vitest";
import { planRefund } from "@/modules/finance/credit/refunds";

const installments = [
  { id: "i1", statementMonth: "2026-12" },
  { id: "i2", statementMonth: "2027-01" },
  { id: "i3", statementMonth: "2027-02" },
];
const card = { closingDay: 10, dueDay: 20 };

describe("planRefund: refunding an installment purchase", () => {
  it("a refund before closing cancels the installments on later statements", () => {
    const p = planRefund({
      refundDate: "2026-12-06",
      ...card,
      installments: installments,
    });
    expect(p.statementMonth).toBe("2026-12");
    expect(p.dueDate).toBe("2026-12-20");
    expect(p.voidIds).toEqual(["i2", "i3"]);
  });

  it("a refund after closing lands on the next statement and keeps its installment", () => {
    const p = planRefund({
      refundDate: "2026-12-15",
      ...card,
      installments: installments,
    });
    expect(p.statementMonth).toBe("2027-01");
    expect(p.voidIds).toEqual(["i3"]);
  });

  it("a late refund cancels nothing: everything was already billed", () => {
    const p = planRefund({
      refundDate: "2027-03-01",
      ...card,
      installments: installments,
    });
    expect(p.voidIds).toEqual([]);
    expect(p.statementMonth).toBe("2027-03");
  });

  it("paid in full cancels nothing, just credits the refund's statement", () => {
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

  it("never cancels the installment on the refund's own statement", () => {
    const p = planRefund({
      refundDate: "2026-12-10",
      ...card,
      installments: installments,
    });
    expect(p.voidIds).not.toContain("i1");
  });
});
