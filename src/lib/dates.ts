// Datas de calendário são texto AAAA-MM-DD, sem horário, para o fuso nunca
// deslocar o dia. O fuso é sempre um parâmetro, nunca uma constante.

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

type CalendarParts = { year: number; month: number; day: number };

const pad2 = (n: number) => String(n).padStart(2, "0");
const pad4 = (n: number) => String(n).padStart(4, "0");

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new RangeError(`ano ou mês inválido: ${year}-${month}`);
  }
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function parseCalendarDate(value: string): CalendarParts {
  const match = CALENDAR_DATE.exec(value);
  if (match === null) {
    throw new RangeError(`data de calendário inválida: ${value}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError(`data de calendário inválida: ${value}`);
  }
  return { year, month, day };
}

function formatCalendarDate({ year, month, day }: CalendarParts): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function isValidCalendarDate(value: string): boolean {
  try {
    parseCalendarDate(value);
    return true;
  } catch {
    return false;
  }
}

export function toCalendarDate(instant: Date, timeZone: string): string {
  if (Number.isNaN(instant.getTime())) {
    throw new RangeError("instante inválido");
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const pick = (type: "year" | "month" | "day"): number => {
    const found = parts.find((part) => part.type === type);
    if (found === undefined) {
      throw new Error(`faltou ${type} na formatação do instante`);
    }
    return Number(found.value);
  };
  return formatCalendarDate({
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
  });
}

export function competenceMonth(date: string): string {
  const { year, month } = parseCalendarDate(date);
  return `${pad4(year)}-${pad2(month)}`;
}

export function addMonths(date: string, months: number): string {
  if (!Number.isInteger(months)) {
    throw new RangeError("months deve ser inteiro");
  }
  const { year, month, day } = parseCalendarDate(date);
  const index = year * 12 + (month - 1) + months;
  const newYear = Math.floor(index / 12);
  const newMonth = index - newYear * 12 + 1;
  if (newYear < 1 || newYear > 9999) {
    throw new RangeError("resultado fora do intervalo de anos suportado");
  }
  return formatCalendarDate({
    year: newYear,
    month: newMonth,
    day: Math.min(day, daysInMonth(newYear, newMonth)),
  });
}

// Compra até o dia do fechamento (inclusive) cai na fatura que fecha naquele
// mês; depois dele, na seguinte. Em mês curto o fechamento vale o último dia.
// Convenção a confirmar com os cartões reais na F3.
export function statementMonth(
  purchaseDate: string,
  closingDay: number,
): string {
  if (!Number.isInteger(closingDay) || closingDay < 1 || closingDay > 31) {
    throw new RangeError("closingDay deve ser um inteiro de 1 a 31");
  }
  const { year, month, day } = parseCalendarDate(purchaseDate);
  const effectiveClosing = Math.min(closingDay, daysInMonth(year, month));
  if (day <= effectiveClosing) {
    return `${pad4(year)}-${pad2(month)}`;
  }
  return competenceMonth(addMonths(`${pad4(year)}-${pad2(month)}-01`, 1));
}
