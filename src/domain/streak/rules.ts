// Sequência de dias anotando. Conta dias seguidos em que a pessoa anotou ao
// menos um gasto. Sem culpa: se ainda não anotou hoje, a sequência de ontem continua
// viva até o fim do dia; só zera quando passa um dia inteiro sem anotar.
export type Streak = { current: number; doneToday: boolean };

// Dia civil "AAAA-MM-DD" anterior. Em UTC para não depender do fuso nem do horário de verão.
function previousDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function computeStreak(days: readonly string[], today: string): Streak {
  const set = new Set(days);
  const doneToday = set.has(today);
  let cursor = doneToday ? today : previousDay(today);
  let current = 0;
  while (set.has(cursor)) {
    current += 1;
    cursor = previousDay(cursor);
  }
  return { current, doneToday };
}

export type Reminder =
  | { kind: "none" }
  | { kind: "done"; days: number }
  | { kind: "keep"; days: number }
  | { kind: "restart" };

// O que a tela inicial diz. `hasHistory`: a pessoa já anotou algum gasto à mão.
// Quem nunca anotou não é cobrada (a tela vazia já ensina o primeiro passo).
export function reminderFor(streak: Streak, hasHistory: boolean): Reminder {
  if (!hasHistory) return { kind: "none" };
  if (streak.doneToday) return { kind: "done", days: streak.current };
  if (streak.current > 0) return { kind: "keep", days: streak.current };
  return { kind: "restart" };
}
