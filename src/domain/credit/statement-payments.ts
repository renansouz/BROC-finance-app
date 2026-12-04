import { and, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { financialAccounts, transfers } from "@/db/schema";
import { type Db, withWorkspace } from "@/db/with-workspace";
import { createTransfer } from "@/domain/ledger/service";
import { isValidCalendarDate } from "@/lib/dates";
import { listStatements } from "./statements";

// Pagar a fatura do cartão (FR-09): é uma transferência da conta corrente (ou do
// dinheiro) para a conta do cartão, marcada com o mês da fatura. Nunca é despesa: o
// gasto já foi contado quando a compra foi anotada. Pode pagar em partes, mas nunca
// mais do que a fatura deve.

const id = z.string().refine((v) => validate(v), "id inválido");

const input = z.strictObject({
  cardAccountId: id,
  statementMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "mês inválido"),
  fromAccountId: id,
  amountMinor: z.number().int().positive(),
  paidDate: z.string().refine(isValidCalendarDate, "data inválida"),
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
  return withWorkspace(db, actor.workspaceId, async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
    );
    const [existing] = await tx
      .select({ id: transfers.id })
      .from(transfers)
      .where(eq(transfers.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) return { id: existing.id, created: false };

    // Trava a fatura para dois pagamentos em paralelo não passarem do total.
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
