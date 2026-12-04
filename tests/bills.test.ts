import { describe, expect, it } from "vitest";
import { billSchedule } from "@/domain/bills/schedule";

describe("billSchedule: ocorrências de uma conta fixa mensal (F3-10, F3-11)", () => {
  it("um vencimento por mês, no dia escolhido", () => {
    expect(
      billSchedule({
        dueDay: 10,
        startMonth: "2026-12",
        fromMonth: "2026-12",
        toMonth: "2027-02",
      }),
    ).toEqual([
      { month: "2026-12", dueDate: "2026-12-10" },
      { month: "2027-01", dueDate: "2027-01-10" },
      { month: "2027-02", dueDate: "2027-02-10" },
    ]);
  });

  it("mês curto vence no último dia (31 em fevereiro, 30 em abril)", () => {
    const r = billSchedule({
      dueDay: 31,
      startMonth: "2027-01",
      fromMonth: "2027-01",
      toMonth: "2027-04",
    });
    expect(r.map((x) => x.dueDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
    expect(
      billSchedule({
        dueDay: 30,
        startMonth: "2028-02",
        fromMonth: "2028-02",
        toMonth: "2028-02",
      })[0]?.dueDate,
    ).toBe("2028-02-29"); // ano bissexto
  });

  it("só dentro do início e do fim da conta", () => {
    const r = billSchedule({
      dueDay: 5,
      startMonth: "2027-02",
      endMonth: "2027-04",
      fromMonth: "2026-12",
      toMonth: "2027-08",
    });
    expect(r.map((x) => x.month)).toEqual(["2027-02", "2027-03", "2027-04"]);
  });

  it("janela vazia quando a conta ainda não começou ou já acabou", () => {
    expect(
      billSchedule({
        dueDay: 5,
        startMonth: "2027-06",
        fromMonth: "2026-12",
        toMonth: "2027-01",
      }),
    ).toEqual([]);
    expect(
      billSchedule({
        dueDay: 5,
        startMonth: "2026-01",
        endMonth: "2026-06",
        fromMonth: "2026-12",
        toMonth: "2027-01",
      }),
    ).toEqual([]);
  });

  it("recusa dia ou mês inválido", () => {
    expect(() =>
      billSchedule({
        dueDay: 0,
        startMonth: "2026-12",
        fromMonth: "2026-12",
        toMonth: "2026-12",
      }),
    ).toThrow(RangeError);
    expect(() =>
      billSchedule({
        dueDay: 32,
        startMonth: "2026-12",
        fromMonth: "2026-12",
        toMonth: "2026-12",
      }),
    ).toThrow(RangeError);
    expect(() =>
      billSchedule({
        dueDay: 5,
        startMonth: "2026-13",
        fromMonth: "2026-12",
        toMonth: "2026-12",
      }),
    ).toThrow(RangeError);
    expect(() =>
      billSchedule({
        dueDay: 5,
        startMonth: "2026-12",
        fromMonth: "2027-01",
        toMonth: "2026-12",
      }),
    ).toThrow(RangeError);
  });
});
