import { installmentSchedule } from "./installments";

// Estorno de uma compra no crédito (F3-09). O banco cancela as parcelas que ainda não
// foram cobradas (fatura depois da fatura do estorno) e devolve o que já foi cobrado
// como crédito na fatura do estorno. A fatura do estorno é a que receberia uma compra
// feita na data do estorno.
export function planRefund(args: {
  refundDate: string;
  closingDay: number;
  dueDay: number;
  installments: readonly { id: string; statementMonth: string }[];
}): { statementMonth: string; dueDate: string; voidIds: string[] } {
  const [slot] = installmentSchedule({
    purchaseDate: args.refundDate,
    closingDay: args.closingDay,
    dueDay: args.dueDay,
    amounts: [1],
  });
  if (!slot) throw new RangeError("data de estorno inválida");
  return {
    statementMonth: slot.statementMonth,
    dueDate: slot.dueDate,
    voidIds: args.installments
      .filter((i) => i.statementMonth > slot.statementMonth)
      .map((i) => i.id),
  };
}
