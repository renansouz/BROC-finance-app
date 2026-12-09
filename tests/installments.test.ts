import { describe, expect, it } from "vitest";
import {
  installmentSchedule,
  splitInstallments,
  suggestClosingDay,
} from "@/modules/finance/credit/installments";

describe("splitInstallments: installment cents (FR-13)", () => {
  it("R$ 100,00 in 3x = 33,34 + 33,33 + 33,33", () => {
    expect(splitInstallments(10_000, 3)).toEqual([3334, 3333, 3333]);
  });

  it("an exact split changes nothing", () => {
    expect(splitInstallments(120_000, 6)).toEqual(Array(6).fill(20_000));
  });

  it("leftover cents go one at a time to the first installments", () => {
    expect(splitInstallments(10, 4)).toEqual([3, 3, 2, 2]);
  });

  it("1x is the amount itself", () => {
    expect(splitInstallments(5_990, 1)).toEqual([5_990]);
  });

  it("for any amount and count: sums to the total, max 1 cent apart, never increasing", () => {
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
  ])("rejects total %s in %s installments", (total, n) => {
    expect(() => splitInstallments(total, n)).toThrow(RangeError);
  });
});

describe("installmentSchedule: which statement and due date for each installment", () => {
  const base = { closingDay: 10, dueDay: 20 };

  it("purchase up to closing lands on this month's statement; due the same month when due day is after closing", () => {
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

  it("the closing day itself still lands on the closing statement", () => {
    const [p] = installmentSchedule({
      ...base,
      purchaseDate: "2026-12-10",
      amounts: [100],
    });
    expect(p?.statementMonth).toBe("2026-12");
  });

  it("purchase after closing goes to the next statement", () => {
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

  it("due day before closing falls in the month after the statement", () => {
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

  it("due day 31 in a short month uses the last day", () => {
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

  it("12 installments cross the new year in consecutive months, numbered 1 to 12", () => {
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

  it("rejects closing or due day outside 1 to 31 and an empty list", () => {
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

describe("suggestClosingDay: guess from the due day", () => {
  it.each([
    [20, 13],
    [10, 3],
    [8, 1],
    [7, 30],
    [5, 28],
    [1, 24],
    [31, 24],
  ])("due day %s suggests closing day %s", (due, closing) => {
    expect(suggestClosingDay(due)).toBe(closing);
  });

  it("rejects a day outside 1 to 31", () => {
    for (const bad of [0, 32, 1.5]) {
      expect(() => suggestClosingDay(bad)).toThrow(RangeError);
    }
  });
});
