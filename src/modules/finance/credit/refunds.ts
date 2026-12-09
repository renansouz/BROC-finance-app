import { installmentSchedule } from "./installments";

// Refund: cancel installments not billed yet, and credit what was already billed
// on the refund's statement.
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
  if (!slot) throw new RangeError("invalid refund date");
  return {
    statementMonth: slot.statementMonth,
    dueDate: slot.dueDate,
    voidIds: args.installments
      .filter((i) => i.statementMonth > slot.statementMonth)
      .map((i) => i.id),
  };
}
