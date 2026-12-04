import { describe, expect, it } from "vitest";
import {
  installmentSchedule,
  splitInstallments,
  suggestClosingDay,
} from "@/domain/credit/installments";

describe("splitInstallments: centavos das parcelas (FR-13)", () => {
  it("R$ 100,00 em 3x = 33,34 + 33,33 + 33,33", () => {
    expect(splitInstallments(10_000, 3)).toEqual([3334, 3333, 3333]);
  });

  it("divisão exata não mexe em nada", () => {
    expect(splitInstallments(120_000, 6)).toEqual(Array(6).fill(20_000));
  });

  it("o resto vai um centavo por vez para as primeiras parcelas", () => {
    expect(splitInstallments(10, 4)).toEqual([3, 3, 2, 2]);
  });

  it("em 1x é o próprio valor", () => {
    expect(splitInstallments(5_990, 1)).toEqual([5_990]);
  });

  it("para qualquer valor e número de parcelas: soma igual ao total, diferença máxima de 1 centavo, nunca crescente", () => {
    for (let n = 1; n <= 36; n++) {
      for (const total of [n, n + 1, 99, 100, 101, 12_345, 99_999, 1_000_001]) {
        if (total < n) continue;
        const parts = splitInstallments(total, n);
        expect(parts).toHaveLength(n);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
        expect([...parts].sort((a, b) => b - a)).toEqual(parts);
        expect(parts.every((p) => Number.isSafeInteger(p) && p > 0)).toBe(true);
      }
    }
  });

  it.each([
    [0, 3],
    [-100, 3],
    [10_000, 0],
    [10_000, -1],
    [10_000, 2.5],
    [100.5, 3],
    [2, 3], // uma parcela ficaria com zero centavo
    [10_000, 61],
  ])("recusa total %s em %s parcelas", (total, n) => {
    expect(() => splitInstallments(total, n)).toThrow(RangeError);
  });
});

describe("installmentSchedule: em qual fatura e quando vence cada parcela", () => {
  const base = { closingDay: 10, dueDay: 20 };

  it("compra até o fechamento entra na fatura do mês; vence no mesmo mês se o vencimento é depois do fechamento", () => {
    const s = installmentSchedule({
      ...base,
      purchaseDate: "2026-12-05",
      amounts: [100, 100],
    });
    expect(s).toEqual([
      {
        number: 1,
        amountMinor: 100,
        statementMonth: "2026-12",
        dueDate: "2026-12-20",
      },
      {
        number: 2,
        amountMinor: 100,
        statementMonth: "2027-01",
        dueDate: "2027-01-20",
      },
    ]);
  });

  it("o dia do fechamento ainda entra na fatura que fecha (convenção a confirmar com os cartões reais)", () => {
    const [p] = installmentSchedule({
      ...base,
      purchaseDate: "2026-12-10",
      amounts: [100],
    });
    expect(p?.statementMonth).toBe("2026-12");
  });

  it("compra depois do fechamento vai para a fatura seguinte", () => {
    const [p] = installmentSchedule({
      ...base,
      purchaseDate: "2026-12-11",
      amounts: [100],
    });
    expect(p).toMatchObject({
      statementMonth: "2027-01",
      dueDate: "2027-01-20",
    });
  });

  it("vencimento antes do fechamento cai no mês seguinte ao da fatura", () => {
    const [p] = installmentSchedule({
      closingDay: 25,
      dueDay: 5,
      purchaseDate: "2026-12-10",
      amounts: [100],
    });
    expect(p).toMatchObject({
      statementMonth: "2026-12",
      dueDate: "2027-01-05",
    });
  });

  it("vencimento 31 em mês curto vale o último dia do mês", () => {
    const s = installmentSchedule({
      closingDay: 20,
      dueDay: 31,
      purchaseDate: "2027-01-05",
      amounts: [1, 1, 1],
    });
    expect(s.map((p) => p.dueDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("12 parcelas atravessam a virada do ano em meses seguidos, numeradas de 1 a 12", () => {
    const s = installmentSchedule({
      ...base,
      purchaseDate: "2026-11-03",
      amounts: Array(12).fill(100),
    });
    expect(s.map((p) => p.number)).toEqual(
      [...Array(12).keys()].map((i) => i + 1),
    );
    expect(s[0]?.statementMonth).toBe("2026-11");
    expect(s[2]?.statementMonth).toBe("2027-01");
    expect(s[11]?.statementMonth).toBe("2027-10");
  });

  it("recusa dia de fechamento ou vencimento fora de 1 a 31 e lista vazia", () => {
    for (const bad of [0, 32, 1.5]) {
      expect(() =>
        installmentSchedule({
          closingDay: bad,
          dueDay: 20,
          purchaseDate: "2026-12-05",
          amounts: [1],
        }),
      ).toThrow(RangeError);
      expect(() =>
        installmentSchedule({
          closingDay: 10,
          dueDay: bad,
          purchaseDate: "2026-12-05",
          amounts: [1],
        }),
      ).toThrow(RangeError);
    }
    expect(() =>
      installmentSchedule({ ...base, purchaseDate: "2026-12-05", amounts: [] }),
    ).toThrow(RangeError);
  });
});

describe("suggestClosingDay: sugestão a partir do vencimento", () => {
  // Prazo de 7 dias, o do Nubank e o mais comum entre os bancos digitais. É só uma
  // sugestão: a pessoa corrige com o dia que está na fatura.
  it.each([
    [20, 13],
    [10, 3],
    [8, 1],
    [7, 30],
    [5, 28],
    [1, 24],
    [31, 24],
  ])("vencimento %s sugere fechamento %s", (due, closing) => {
    expect(suggestClosingDay(due)).toBe(closing);
  });

  it("recusa dia fora de 1 a 31", () => {
    for (const bad of [0, 32, 1.5]) {
      expect(() => suggestClosingDay(bad)).toThrow(RangeError);
    }
  });
});
