import { addMonths, daysInMonth, statementMonth } from "@/lib/dates";

// Pure credit installment math.

export const MAX_INSTALLMENTS = 60;

// Whole cents. Leftover cents go to the first installments:
// 100,00 in 3x = 33,34 + 33,33 + 33,33.
export function splitInstallments(totalMinor: number, count: number): number[] {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new RangeError("total must be a positive integer in cents");
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) {
    throw new RangeError(`parcelas devem ser de 1 a ${MAX_INSTALLMENTS}`);
  }
  if (totalMinor < count) {
    throw new RangeError("total is less than 1 cent per installment");
  }
  const base = Math.floor(totalMinor / count);
  const rest = totalMinor - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0));
}

export type ScheduledInstallment = {
  number: number;
  amountMinor: number;
  statementMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
};

const dayOk = (d: number) => Number.isInteger(d) && d >= 1 && d <= 31;

// Installment 1 goes on the purchase statement, then one per month. The due date
// is in the statement month when it falls after closing, otherwise the next month.
export function installmentSchedule(input: {
  purchaseDate: string;
  closingDay: number;
  dueDay: number;
  amounts: readonly number[];
}): ScheduledInstallment[] {
  const { purchaseDate, closingDay, dueDay, amounts } = input;
  if (!dayOk(closingDay) || !dayOk(dueDay)) {
    throw new RangeError("closing and due days must be 1 to 31");
  }
  if (amounts.length === 0) {
    throw new RangeError("need at least one installment");
  }
  const first = statementMonth(purchaseDate, closingDay);
  const dueNextMonth = dueDay <= closingDay;
  return amounts.map((amountMinor, i) => {
    const month = addMonths(`${first}-01`, i).slice(0, 7);
    const dueMonth = dueNextMonth
      ? addMonths(`${month}-01`, 1).slice(0, 7)
      : month;
    const [y, m] = dueMonth.split("-").map(Number) as [number, number];
    const day = Math.min(dueDay, daysInMonth(y, m));
    return {
      number: i + 1,
      amountMinor,
      statementMonth: month,
      dueDate: `${dueMonth}-${String(day).padStart(2, "0")}`,
    };
  });
}

// Closing day guess: 7 days before due (Nubank's gap, common in digital banks).
// Just a starting point, the statement has the real day.
export function suggestClosingDay(dueDay: number): number {
  if (!dayOk(dueDay)) throw new RangeError("due day must be 1 to 31");
  const closing = dueDay - 7;
  return closing >= 1 ? closing : closing + 30;
}
