import { and, eq } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { transactions } from "@/db/schema";
import type { Tx } from "@/db/with-workspace";
import { isValidCalendarDate } from "@/lib/dates";
import { type Actor, createTransaction, LedgerError } from "./service";

const input = z.strictObject({
  accountId: z.string().refine((v) => validate(v), "id inválido"),
  balanceMinor: z
    .number()
    .int()
    .refine((v) => v !== 0, "saldo zero não precisa de lançamento"),
  date: z.string().refine(isValidCalendarDate, "data inválida"),
});

// FR-30: o saldo nunca é campo. O saldo de abertura é um lançamento adjustment, com o
// sinal do saldo (negativo vira saída). A chave de idempotência opening:<conta> usa a
// trava única que já existe e garante um saldo inicial por conta. Se o lançamento for
// excluído (exclusão lógica), a chave continua ocupada: corrigir é editar, não recriar.
export async function setOpeningBalance(tx: Tx, actor: Actor, raw: unknown) {
  const parsed = input.safeParse(raw);
  if (!parsed.success) {
    throw new LedgerError(
      "invalid_input",
      parsed.error.issues.map((i) => i.message).join("; "),
    );
  }
  const { accountId, balanceMinor, date } = parsed.data;
  const key = `opening:${accountId}`;
  const [existing] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.workspaceId, actor.workspaceId),
        eq(transactions.idempotencyKey, key),
      ),
    )
    .limit(1);
  if (existing) {
    throw new LedgerError(
      "opening_balance_exists",
      "a conta já tem saldo inicial",
    );
  }
  return createTransaction(tx, actor, {
    kind: "adjustment",
    direction: balanceMinor > 0 ? "in" : "out",
    amountMinor: Math.abs(balanceMinor),
    purchaseDate: date,
    accountId,
    description: "Saldo inicial",
    idempotencyKey: key,
  });
}
