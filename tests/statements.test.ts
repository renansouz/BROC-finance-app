import { describe, expect, it } from "vitest";
import { buildStatements } from "@/modules/finance/credit/statements";

const card = {
  accountId: "a1",
  cardName: "Crédito Leo",
  closingDay: 10,
  dueDay: 20,
};
const purchase = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  ...card,
  amountMinor: 5_000,
  purchaseDate: "2026-12-05",
  description: "Mercado",
  installments: [] as {
    id: string;
    number: number;
    count: number;
    amountMinor: number;
    statementMonth: string;
    dueDate: string;
  }[],
  ...over,
});

describe("buildStatements: card statements (FR-08, FR-11)", () => {
  it("a paid-in-full purchase lands on this month's statement, due on the card's day", () => {
    const [s] = buildStatements([purchase()]);
    expect(s).toMatchObject({
      accountId: "a1",
      cardName: "Crédito Leo",
      statementMonth: "2026-12",
      dueDate: "2026-12-20",
      totalMinor: 5_000,
    });
    expect(s?.items).toEqual([
      {
        description: "Mercado",
        amountMinor: 5_000,
        purchaseDate: "2026-12-05",
      },
    ]);
  });

  it("purchase after closing goes to the next statement", () => {
    const [s] = buildStatements([purchase({ purchaseDate: "2026-12-11" })]);
    expect(s).toMatchObject({
      statementMonth: "2027-01",
      dueDate: "2027-01-20",
    });
  });

  it("sums purchases on the same statement and splits statements by month", () => {
    const list = buildStatements([
      purchase({ id: "a", amountMinor: 1_000 }),
      purchase({ id: "b", amountMinor: 2_500, purchaseDate: "2026-12-10" }),
      purchase({ id: "c", amountMinor: 700, purchaseDate: "2026-12-20" }),
    ]);
    expect(list.map((s) => [s.statementMonth, s.totalMinor])).toEqual([
      ["2026-12", 3_500],
      ["2027-01", 700],
    ]);
  });

  it("installment purchases come in by installment, not the total, never double counted", () => {
    const installments = [
      {
        id: "i1",
        number: 1,
        count: 3,
        amountMinor: 10_000,
        statementMonth: "2026-12",
        dueDate: "2026-12-20",
      },
      {
        id: "i2",
        number: 2,
        count: 3,
        amountMinor: 10_000,
        statementMonth: "2027-01",
        dueDate: "2027-01-20",
      },
      {
        id: "i3",
        number: 3,
        count: 3,
        amountMinor: 10_000,
        statementMonth: "2027-02",
        dueDate: "2027-02-20",
      },
    ];
    const list = buildStatements([
      purchase({
        amountMinor: 30_000,
        description: "Geladeira",
        installments: installments,
      }),
    ]);
    expect(
      list.map((s) => [s.statementMonth, s.dueDate, s.totalMinor]),
    ).toEqual([
      ["2026-12", "2026-12-20", 10_000],
      ["2027-01", "2027-01-20", 10_000],
      ["2027-02", "2027-02-20", 10_000],
    ]);
    expect(list[0]?.items[0]).toEqual({
      description: "Geladeira",
      amountMinor: 10_000,
      purchaseDate: "2026-12-05",
      number: 1,
      count: 3,
    });
    expect(list.flatMap((s) => s.items)).toHaveLength(3);
  });

  it("different cards get separate statements, sorted by due date and name", () => {
    const list = buildStatements([
      purchase({
        id: "x",
        accountId: "a2",
        cardName: "Crédito Ana",
        closingDay: 25,
        dueDay: 5,
      }),
      purchase({ id: "y" }),
    ]);
    expect(list.map((s) => [s.cardName, s.dueDate])).toEqual([
      ["Crédito Leo", "2026-12-20"],
      ["Crédito Ana", "2027-01-05"],
    ]);
  });

  it("a purchase without description shows no text (the screen uses the category)", () => {
    const [s] = buildStatements([purchase({ description: null })]);
    expect(s?.items[0]?.description).toBeNull();
  });

  it("no purchases, no statements", () => {
    expect(buildStatements([])).toEqual([]);
  });
});
