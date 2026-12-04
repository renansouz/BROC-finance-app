import { describe, expect, it } from "vitest";
import { computeStreak, reminderFor } from "@/domain/streak/rules";

const T = "2026-12-04";

describe("sequência de dias anotando (F5-13)", () => {
  it("sem nenhum dia, a sequência é zero", () => {
    expect(computeStreak([], T)).toEqual({ current: 0, doneToday: false });
  });

  it("só hoje conta 1 e já está feito", () => {
    expect(computeStreak([T], T)).toEqual({ current: 1, doneToday: true });
  });

  it("dias seguidos até hoje somam", () => {
    expect(computeStreak(["2026-12-02", "2026-12-03", T], T)).toEqual({
      current: 3,
      doneToday: true,
    });
  });

  it("sem hoje, a sequência de ontem continua viva (dá tempo de anotar)", () => {
    expect(computeStreak(["2026-12-02", "2026-12-03"], T)).toEqual({
      current: 2,
      doneToday: false,
    });
  });

  it("sem hoje nem ontem, a sequência acabou", () => {
    expect(computeStreak(["2026-12-01", "2026-12-02"], T)).toEqual({
      current: 0,
      doneToday: false,
    });
  });

  it("um buraco quebra a sequência: só conta o trecho mais recente", () => {
    expect(
      computeStreak([T, "2026-12-03", "2026-12-01", "2026-11-30"], T),
    ).toEqual({ current: 2, doneToday: true });
  });

  it("repetidos e fora de ordem não mudam o resultado", () => {
    expect(
      computeStreak([T, "2026-12-03", T, "2026-12-03", "2026-12-02"], T),
    ).toEqual({ current: 3, doneToday: true });
  });

  it("dia no futuro não conta", () => {
    expect(computeStreak(["2026-12-05", "2026-12-06"], T)).toEqual({
      current: 0,
      doneToday: false,
    });
    expect(computeStreak(["2026-12-05", T], T)).toEqual({
      current: 1,
      doneToday: true,
    });
  });

  it("atravessa a virada de mês e de ano", () => {
    expect(
      computeStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01"),
    ).toEqual({ current: 3, doneToday: true });
  });

  it("atravessa o 29 de fevereiro de ano bissexto e não inventa o de ano comum", () => {
    expect(
      computeStreak(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01"),
    ).toEqual({ current: 3, doneToday: true });
    expect(computeStreak(["2027-02-28", "2027-03-01"], "2027-03-01")).toEqual({
      current: 2,
      doneToday: true,
    });
  });
});

describe("qual lembrete mostrar (F5-13)", () => {
  it("quem nunca anotou à mão não recebe cobrança", () => {
    expect(reminderFor({ current: 0, doneToday: false }, false)).toEqual({
      kind: "none",
    });
  });

  it("já anotou hoje: só mostra a sequência", () => {
    expect(reminderFor({ current: 4, doneToday: true }, true)).toEqual({
      kind: "done",
      days: 4,
    });
  });

  it("sequência viva e hoje em aberto: lembra de manter", () => {
    expect(reminderFor({ current: 3, doneToday: false }, true)).toEqual({
      kind: "keep",
      days: 3,
    });
  });

  it("com 1 dia de sequência e hoje em aberto, já vale manter", () => {
    expect(reminderFor({ current: 1, doneToday: false }, true)).toEqual({
      kind: "keep",
      days: 1,
    });
  });

  it("sequência quebrada, mas já anotou antes: convida a recomeçar, sem culpa", () => {
    expect(reminderFor({ current: 0, doneToday: false }, true)).toEqual({
      kind: "restart",
    });
  });
});
