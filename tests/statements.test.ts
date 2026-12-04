import { describe, expect, it } from "vitest";
import { buildStatements } from "@/domain/credit/statements";

const card = {
  accountId: "a1",
  cardName: "Crédito Renan",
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

describe("buildStatements: faturas do cartão (FR-08, FR-11)", () => {
  it("compra à vista cai na fatura do mês e vence no dia do cartão", () => {
    const [s] = buildStatements([purchase()]);
    expect(s).toMatchObject({
      accountId: "a1",
      cardName: "Crédito Renan",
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

  it("compra depois do fechamento vai para a fatura seguinte", () => {
    const [s] = buildStatements([purchase({ purchaseDate: "2026-12-11" })]);
    expect(s).toMatchObject({
      statementMonth: "2027-01",
      dueDate: "2027-01-20",
    });
  });

  it("soma as compras da mesma fatura e separa as faturas por mês", () => {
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

  it("compra parcelada entra pelas parcelas, não pelo total, e não conta duas vezes", () => {
    const parcelas = [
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
        installments: parcelas,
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

  it("cartões diferentes ficam em faturas separadas, ordenadas por vencimento e nome", () => {
    const list = buildStatements([
      purchase({
        id: "x",
        accountId: "a2",
        cardName: "Crédito Nicole",
        closingDay: 25,
        dueDay: 5,
      }),
      purchase({ id: "y" }),
    ]);
    expect(list.map((s) => [s.cardName, s.dueDate])).toEqual([
      ["Crédito Renan", "2026-12-20"],
      ["Crédito Nicole", "2027-01-05"],
    ]);
  });

  it("compra sem descrição aparece sem texto (a tela usa a categoria)", () => {
    const [s] = buildStatements([purchase({ description: null })]);
    expect(s?.items[0]?.description).toBeNull();
  });

  it("sem compras, sem faturas", () => {
    expect(buildStatements([])).toEqual([]);
  });
});
