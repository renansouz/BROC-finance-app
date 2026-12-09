import { and, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { financialAccounts, transfers } from "@/core/db/schema";
import { type Db, withActor } from "@/core/db/with-workspace";
import { isValidCalendarDate } from "@/lib/dates";
import { createTransfer } from "@/modules/finance/ledger/service";
import { listStatements } from "./statements";

// Paying a statement is a transfer from checking or cash to the card account,
// tagged with the month. Never an expense. Partial is fine, more than owed isn't.

const id = z.string().refine((v) => validate(v), "invalid id");

const input = z.strictObject({
  cardAccountId: id,
  statementMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "invalid month"),
  fromAccountId: id,
  amountMinor: z.number().int().positive(),
  paidDate: z.string().refine(isValidCalendarDate, "invalid date"),
  key: id,
});

export type StatementPaymentCode =
  | "statement_not_found"
  | "amount_exceeds_open"
  | "invalid_source";

export class StatementPaymentError extends Error {
  constructor(readonly code: StatementPaymentCode) {
    super(code);
    this.name = "StatementPaymentError";
  }
}

type Actor = { workspaceId: string; memberId: string };

export async function payStatement(
  db: Db,
  actor: Actor,
  raw: unknown,
): Promise<{ id: string; created: boolean }> {
  const data = input.parse(raw);
  const idempotencyKey = `statement-payment:${data.key}`;
  return withActor(db, actor, async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
    );
    const [existing] = await tx
      .select({ id: transfers.id })
      .from(transfers)
      .where(eq(transfers.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) return { id: existing.id, created: false };

    // Lock the statement so parallel payments can't exceed it.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`statement:${data.cardAccountId}:${data.statementMonth}`}, 0))`,
    );
    const statement = (await listStatements(tx, "0001-01-01")).find(
      (s) =>
        s.accountId === data.cardAccountId &&
        s.statementMonth === data.statementMonth,
    );
    if (!statement) throw new StatementPaymentError("statement_not_found");
    if (data.amountMinor > statement.totalMinor - statement.paidMinor) {
      throw new StatementPaymentError("amount_exceeds_open");
    }
    const [source] = await tx
      .select({ type: financialAccounts.type })
      .from(financialAccounts)
      .where(
        and(
          eq(financialAccounts.id, data.fromAccountId),
          isNull(financialAccounts.deletedAt),
        ),
      )
      .limit(1);
    if (source && source.type !== "checking" && source.type !== "cash") {
      throw new StatementPaymentError("invalid_source");
    }
    const row = await createTransfer(tx, actor, {
      fromAccountId: data.fromAccountId,
      toAccountId: data.cardAccountId,
      amountMinor: data.amountMinor,
      transferDate: data.paidDate,
      statementMonth: data.statementMonth,
      idempotencyKey,
    });
    return { id: row.id, created: true };
  });
}
