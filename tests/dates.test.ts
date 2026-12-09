import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addMonths,
  competenceMonth,
  daysInMonth,
  isValidCalendarDate,
  statementMonth,
  toCalendarDate,
} from "@/lib/dates";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (year: number, month: number, day: number) =>
  `${year}-${pad(month)}-${pad(day)}`;

describe("toCalendarDate: the same instant in different time zones", () => {
  it.each([
    ["2026-11-28T02:30:00Z", "America/Sao_Paulo", "2026-11-27"],
    ["2026-11-28T02:30:00Z", "UTC", "2026-11-28"],
    ["2026-11-28T02:30:00Z", "Asia/Tokyo", "2026-11-28"],
    ["2026-11-28T02:30:00Z", "America/New_York", "2026-11-27"],
    ["2026-12-01T02:59:59Z", "America/Sao_Paulo", "2026-11-30"],
    ["2026-12-01T03:00:00Z", "America/Sao_Paulo", "2026-12-01"],
    ["2027-01-01T02:59:59Z", "America/Sao_Paulo", "2026-12-31"],
    ["2026-12-31T13:30:00Z", "Australia/Sydney", "2027-01-01"],
    ["2026-12-31T09:59:59Z", "Pacific/Kiritimati", "2026-12-31"],
    ["2026-12-31T10:00:00Z", "Pacific/Kiritimati", "2027-01-01"],
    ["2028-02-29T12:00:00Z", "UTC", "2028-02-29"],
  ])("%s in %s becomes %s", (instant, zone, expected) => {
    expect(toCalendarDate(new Date(instant), zone)).toBe(expected);
  });

  it("rejects an unknown time zone", () => {
    expect(() => toCalendarDate(new Date(), "Marte/Olympus")).toThrow();
  });

  it("rejects an invalid instant", () => {
    expect(() =>
      toCalendarDate(new Date("não é data"), "America/Sao_Paulo"),
    ).toThrow();
  });
});

describe("isValidCalendarDate", () => {
  it.each(["2026-11-27", "2028-02-29", "2000-02-29", "2026-12-31"])(
    "accepts %s",
    (value) => {
      expect(isValidCalendarDate(value)).toBe(true);
    },
  );

  it.each([
    "2026-02-29",
    "2100-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-11-00",
    "2026-11-31",
    "2026-1-1",
    "26-11-27",
    "2026/11/27",
    "27/11/2026",
    "",
    "2026-11-27T00:00:00Z",
  ])("rejects %j", (value) => {
    expect(isValidCalendarDate(value)).toBe(false);
  });
});

describe("competenceMonth", () => {
  it.each([
    ["2026-11-27", "2026-11"],
    ["2026-01-01", "2026-01"],
    ["2026-12-31", "2026-12"],
  ])("%s has competence %s", (date, month) => {
    expect(competenceMonth(date)).toBe(month);
  });

  it.each(["2026-02-30", "2026-13-01", "", "27/11/2026"])(
    "rejects invalid date %j",
    (date) => {
      expect(() => competenceMonth(date)).toThrow();
    },
  );
});

describe("daysInMonth", () => {
  it.each([
    [2026, 1, 31],
    [2026, 2, 28],
    [2028, 2, 29],
    [2100, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
    [2026, 11, 30],
    [2026, 12, 31],
  ])("%i-%i has %i days", (year, month, days) => {
    expect(daysInMonth(year, month)).toBe(days);
  });

  it.each([
    [2026, 0],
    [2026, 13],
    [2026, 1.5],
  ])("rejects invalid month %i-%s", (year, month) => {
    expect(() => daysInMonth(year, month)).toThrow();
  });
});

describe("addMonths: never overflows the month", () => {
  it.each([
    ["2026-01-31", 1, "2026-02-28"],
    ["2028-01-31", 1, "2028-02-29"],
    ["2026-11-27", 2, "2027-01-27"],
    ["2026-01-15", -1, "2025-12-15"],
    ["2026-03-31", -1, "2026-02-28"],
    ["2026-01-31", 12, "2027-01-31"],
    ["2026-05-31", 1, "2026-06-30"],
    ["2026-11-27", 0, "2026-11-27"],
  ])("%s plus %i months is %s", (date, months, expected) => {
    expect(addMonths(date, months)).toBe(expected);
  });

  it("rejects an invalid date and a non-integer count", () => {
    expect(() => addMonths("2026-02-30", 1)).toThrow();
    expect(() => addMonths("2026-11-27", 1.5)).toThrow();
  });
});

describe("statementMonth: which statement a purchase lands on", () => {
  it.each([
    ["2026-11-10", 15, "2026-11"],
    ["2026-11-15", 15, "2026-11"],
    ["2026-11-16", 15, "2026-12"],
    ["2026-12-20", 15, "2027-01"],
    ["2026-02-28", 31, "2026-02"],
    ["2028-02-29", 31, "2028-02"],
    ["2026-04-30", 31, "2026-04"],
    ["2026-02-28", 30, "2026-02"],
    ["2026-01-01", 1, "2026-01"],
    ["2026-01-02", 1, "2026-02"],
  ])(
    "purchase on %s with closing day %i lands on the %s statement",
    (date, closing, expected) => {
      expect(statementMonth(date, closing)).toBe(expected);
    },
  );

  it.each([0, 32, 1.5, Number.NaN])("rejects closing day %s", (closing) => {
    expect(() => statementMonth("2026-11-10", closing)).toThrow();
  });

  it("rejects an invalid purchase date", () => {
    expect(() => statementMonth("2026-02-30", 15)).toThrow();
  });
});

const validDate = fc
  .record({
    year: fc.integer({ min: 1970, max: 2100 }),
    month: fc.integer({ min: 1, max: 12 }),
    day: fc.integer({ min: 1, max: 31 }),
  })
  .filter(({ year, month, day }) => day <= daysInMonth(year, month))
  .map(({ year, month, day }) => ({
    year,
    month,
    day,
    text: iso(year, month, day),
  }));

describe("properties", () => {
  it("in UTC, the date is the instant's own ISO date", () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date("1970-01-01T00:00:00Z"),
          max: new Date("2100-12-31T23:59:59Z"),
          noInvalidDate: true,
        }),
        (instant) => {
          expect(toCalendarDate(instant, "UTC")).toBe(
            instant.toISOString().slice(0, 10),
          );
        },
      ),
    );
  });

  it("in any time zone, the result is a valid calendar date", () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date("1970-01-01T00:00:00Z"),
          max: new Date("2100-12-31T23:59:59Z"),
          noInvalidDate: true,
        }),
        fc.constantFrom(
          "America/Sao_Paulo",
          "UTC",
          "Asia/Tokyo",
          "America/New_York",
          "Australia/Sydney",
          "Pacific/Kiritimati",
        ),
        (instant, zone) => {
          expect(isValidCalendarDate(toCalendarDate(instant, zone))).toBe(true);
        },
      ),
    );
  });

  it("addMonths moves exactly n months and only shortens the day when needed", () => {
    fc.assert(
      fc.property(
        validDate,
        fc.integer({ min: -240, max: 240 }),
        ({ year, month, day, text }, n) => {
          const index = year * 12 + (month - 1) + n;
          const newYear = Math.floor(index / 12);
          const newMonth = index - newYear * 12 + 1;
          const newDay = Math.min(day, daysInMonth(newYear, newMonth));
          expect(addMonths(text, n)).toBe(iso(newYear, newMonth, newDay));
        },
      ),
    );
  });

  it("the statement is this month's or the next one", () => {
    fc.assert(
      fc.property(
        validDate,
        fc.integer({ min: 1, max: 31 }),
        ({ text }, closing) => {
          const same = competenceMonth(text);
          const next = competenceMonth(addMonths(`${same}-01`, 1));
          expect([same, next]).toContain(statementMonth(text, closing));
        },
      ),
    );
  });

  it("buying later in the same month never lands on an earlier statement", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1970, max: 2100 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 31 }),
        (year, month, a, b, closing) => {
          const early = statementMonth(
            iso(year, month, Math.min(a, b)),
            closing,
          );
          const late = statementMonth(
            iso(year, month, Math.max(a, b)),
            closing,
          );
          expect(early <= late).toBe(true);
        },
      ),
    );
  });
});
