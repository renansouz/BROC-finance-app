// Logging streak, no guilt: if you haven't logged today, yesterday's streak is still
// alive until the day ends.
export type Streak = { current: number; doneToday: boolean };

// Previous calendar day, in UTC so DST never matters.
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

export function reminderFor(streak: Streak, hasHistory: boolean): Reminder {
  if (!hasHistory) return { kind: "none" };
  if (streak.doneToday) return { kind: "done", days: streak.current };
  if (streak.current > 0) return { kind: "keep", days: streak.current };
  return { kind: "restart" };
}
