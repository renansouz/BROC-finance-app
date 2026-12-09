import { and, eq } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { transactions } from "@/core/db/schema";
import type { Tx } from "@/core/db/with-workspace";
import { isValidCalendarDate } from "@/lib/dates";
import { type Actor, createTransaction, LedgerError } from "./service";

const input = z.strictObject({
  accountId: z.string().refine((v) => validate(v), "invalid id"),
  balanceMinor: z
    .number()
    .int()
    .refine((v) => v !== 0, "zero balance needs no entry"),
  date: z.string().refine(isValidCalendarDate, "invalid date"),
});

// Balance is never a field. The opening balance is an adjustment entry, and the key
// opening:<account> allows one per account, even after a soft delete.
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
      "account already has an opening balance",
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
