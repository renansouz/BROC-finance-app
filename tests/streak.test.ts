import { describe, expect, it } from "vitest";
import { computeStreak, reminderFor } from "@/modules/finance/streak/rules";

const T = "2026-12-04";

describe("logging streak", () => {
  it("no days means a zero streak", () => {
    expect(computeStreak([], T)).toEqual({ current: 0, doneToday: false });
  });

  it("only today counts 1 and is done", () => {
    expect(computeStreak([T], T)).toEqual({ current: 1, doneToday: true });
  });

  it("consecutive days up to today add up", () => {
    expect(computeStreak(["2026-12-02", "2026-12-03", T], T)).toEqual({
      current: 3,
      doneToday: true,
    });
  });

  it("without today, yesterday's streak is still alive (there's time to log)", () => {
    expect(computeStreak(["2026-12-02", "2026-12-03"], T)).toEqual({
      current: 2,
      doneToday: false,
    });
  });

  it("without today or yesterday, the streak is over", () => {
    expect(computeStreak(["2026-12-01", "2026-12-02"], T)).toEqual({
      current: 0,
      doneToday: false,
    });
  });

  it("a gap breaks the streak: only the latest run counts", () => {
    expect(
      computeStreak([T, "2026-12-03", "2026-12-01", "2026-11-30"], T),
    ).toEqual({ current: 2, doneToday: true });
  });

  it("duplicates and order don't change the result", () => {
    expect(
      computeStreak([T, "2026-12-03", T, "2026-12-03", "2026-12-02"], T),
    ).toEqual({ current: 3, doneToday: true });
  });

  it("a future day doesn't count", () => {
    expect(computeStreak(["2026-12-05", "2026-12-06"], T)).toEqual({
      current: 0,
      doneToday: false,
    });
    expect(computeStreak(["2026-12-05", T], T)).toEqual({
      current: 1,
      doneToday: true,
    });
  });

  it("crosses month and year boundaries", () => {
    expect(
      computeStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01"),
    ).toEqual({ current: 3, doneToday: true });
  });

  it("crosses Feb 29 in a leap year and doesn't invent it in a common year", () => {
    expect(
      computeStreak(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01"),
    ).toEqual({ current: 3, doneToday: true });
    expect(computeStreak(["2027-02-28", "2027-03-01"], "2027-03-01")).toEqual({
      current: 2,
      doneToday: true,
    });
  });
});

describe("which reminder to show", () => {
  it("someone who never logged by hand gets no nudge", () => {
    expect(reminderFor({ current: 0, doneToday: false }, false)).toEqual({
      kind: "none",
    });
  });

  it("already logged today: just shows the streak", () => {
    expect(reminderFor({ current: 4, doneToday: true }, true)).toEqual({
      kind: "done",
      days: 4,
    });
  });

  it("alive streak and today still open: reminds to keep it", () => {
    expect(reminderFor({ current: 3, doneToday: false }, true)).toEqual({
      kind: "keep",
      days: 3,
    });
  });

  it("a 1-day streak with today open is still worth keeping", () => {
    expect(reminderFor({ current: 1, doneToday: false }, true)).toEqual({
      kind: "keep",
      days: 1,
    });
  });

  it("broken streak but logged before: invites a fresh start, no guilt", () => {
    expect(reminderFor({ current: 0, doneToday: false }, true)).toEqual({
      kind: "restart",
    });
  });
});
