import { addMonths, daysInMonth } from "@/lib/dates";

// Conta fixa mensal (F3-10, F3-11). Função pura: devolve os meses em que a conta vence
// dentro de uma janela, respeitando início e fim. Mês curto vence no último dia.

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
    throw new RangeError("o vencimento deve ser um dia de 1 a 31");
  }
  for (const m of [
    startMonth,
    fromMonth,
    toMonth,
    ...(endMonth ? [endMonth] : []),
  ]) {
    if (!MONTH.test(m)) throw new RangeError("mês inválido");
  }
  if (toMonth < fromMonth)
    throw new RangeError("a janela termina antes de começar");
  // AAAA-MM compara certo como texto; Math.max não serve para texto.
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
