import { addMonths, daysInMonth } from "@/lib/dates";

// Pure: the months a bill is due inside a window. Short months use the last day.

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type BillSlot = { month: string; dueDate: string };

export function billSchedule(input: {
  dueDay: number;
  startMonth: string;
  endMonth?: string | undefined;
  fromMonth: string;
  toMonth: string;
}): BillSlot[] {
  const { dueDay, startMonth, endMonth, fromMonth, toMonth } = input;
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new RangeError("due day must be 1 to 31");
  }
  for (const m of [
    startMonth,
    fromMonth,
    toMonth,
    ...(endMonth ? [endMonth] : []),
  ]) {
    if (!MONTH.test(m)) throw new RangeError("invalid month");
  }
  if (toMonth < fromMonth) throw new RangeError("window ends before it starts");
  // YYYY-MM compares fine as text. Math.max doesn't work on strings.
  const first = [startMonth, fromMonth].sort().at(-1) as string;
  const last = endMonth && endMonth < toMonth ? endMonth : toMonth;
  const slots: BillSlot[] = [];
  for (let m = first; m <= last; m = addMonths(`${m}-01`, 1).slice(0, 7)) {
    const [y, mo] = m.split("-").map(Number) as [number, number];
    const day = Math.min(dueDay, daysInMonth(y, mo));
    slots.push({ month: m, dueDate: `${m}-${String(day).padStart(2, "0")}` });
  }
  return slots;
}
