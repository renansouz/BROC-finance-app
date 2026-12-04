import { addMonths, daysInMonth, statementMonth } from "@/lib/dates";

// Parcelamento no crédito (FR-11 a FR-13). Funções puras: não tocam no banco.

export const MAX_INSTALLMENTS = 60;

// Divide o total em centavos inteiros. O resto vai um centavo por vez para as
// primeiras parcelas: R$ 100,00 em 3x = 33,34 + 33,33 + 33,33 (FR-13).
export function splitInstallments(totalMinor: number, count: number): number[] {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new RangeError("o total deve ser um inteiro positivo de centavos");
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) {
    throw new RangeError(`parcelas devem ser de 1 a ${MAX_INSTALLMENTS}`);
  }
  if (totalMinor < count) {
    throw new RangeError("o total não dá 1 centavo por parcela");
  }
  const base = Math.floor(totalMinor / count);
  const rest = totalMinor - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0));
}

export type ScheduledInstallment = {
  number: number;
  amountMinor: number;
  statementMonth: string; // AAAA-MM da fatura que recebe a parcela
  dueDate: string; // AAAA-MM-DD
};

const dayOk = (d: number) => Number.isInteger(d) && d >= 1 && d <= 31;

// Em qual fatura cai cada parcela e quando ela vence. A parcela 1 vai para a fatura
// da compra (statementMonth); as seguintes, uma fatura por mês. O vencimento é no
// mês da fatura quando vem depois do fechamento, senão no mês seguinte; em mês curto
// vale o último dia.
export function installmentSchedule(input: {
  purchaseDate: string;
  closingDay: number;
  dueDay: number;
  amounts: readonly number[];
}): ScheduledInstallment[] {
  const { purchaseDate, closingDay, dueDay, amounts } = input;
  if (!dayOk(closingDay) || !dayOk(dueDay)) {
    throw new RangeError("fechamento e vencimento devem ser dias de 1 a 31");
  }
  if (amounts.length === 0) {
    throw new RangeError("é preciso pelo menos uma parcela");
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

// Sugestão de fechamento a partir do vencimento: 7 dias antes, o prazo do Nubank e
// o mais comum entre os bancos digitais. Os bancos tradicionais variam (7 a 10 dias)
// e mudam isso sem avisar, então é só ponto de partida: vale o dia que está na fatura.
export function suggestClosingDay(dueDay: number): number {
  if (!dayOk(dueDay)) throw new RangeError("o vencimento deve ser de 1 a 31");
  const closing = dueDay - 7;
  return closing >= 1 ? closing : closing + 30;
}
