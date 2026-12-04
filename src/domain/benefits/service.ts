import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  financialAccounts,
  holders,
  instruments,
  transactions,
} from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { createTransaction } from "@/domain/ledger/service";
import { isValidCalendarDate } from "@/lib/dates";

// VR e VA (E7): recarga mensal e saldo, separados do dinheiro livre (FR-19). Só quem
// tem um meio de VR vê e mexe nisso; quem não tem não tem nenhuma seção sobre o VR.
// A recarga não é receita nem consumo: só enche o saldo do VR. O gasto no VR continua
// sendo gasto de alimentação, como qualquer outro.

type Actor = { workspaceId: string; memberId: string };

export type BenefitErrorCode =
  | "instrument_not_yours"
  | "not_benefit"
  | "credit_not_found";

export class BenefitError extends Error {
  constructor(readonly code: BenefitErrorCode) {
    super(code);
    this.name = "BenefitError";
  }
}

const id = z.string().refine((v) => validate(v), "id inválido");
const creditInput = z.strictObject({
  instrumentId: id,
  amountMinor: z.number().int().positive(),
  date: z.string().refine(isValidCalendarDate, "data inválida"),
  description: z.string().trim().max(140).optional(),
  key: id,
});

// Os VRs da pessoa, com o saldo de cada um.
export async function listMyBenefits(tx: Tx, memberId: string) {
  const rows = await tx.execute(sql`
    select i.id as instrument_id, i.name, a.id as account_id, b.balance_minor
    from instruments i
    join holders h on h.id = i.holder_id
    join financial_accounts a on a.id = i.account_id
    join account_balances b on b.account_id = a.id
    where h.member_id = ${memberId}
      and a.type = 'benefit'
      and i.deleted_at is null and a.deleted_at is null
    order by i.id`);
  return rows.rows.map((r) => ({
    instrumentId: String(r.instrument_id),
    accountId: String(r.account_id),
    name: String(r.name),
    balanceMinor: Number(r.balance_minor),
  }));
}

export async function recordBenefitCredit(
  db: Db,
  actor: Actor,
  raw: unknown,
): Promise<{ id: string; created: boolean }> {
  const data = creditInput.parse(raw);
  const idempotencyKey = `benefit-credit:${data.key}`;
  return withWorkspace(db, actor.workspaceId, async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
    );
    const [existing] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) return { id: existing.id, created: false };
    const [mine] = await tx
      .select({
        holderId: holders.id,
        accountType: financialAccounts.type,
      })
      .from(instruments)
      .innerJoin(holders, eq(holders.id, instruments.holderId))
      .innerJoin(
        financialAccounts,
        eq(financialAccounts.id, instruments.accountId),
      )
      .where(
        and(
          eq(instruments.id, data.instrumentId),
          eq(holders.memberId, actor.memberId),
          isNull(instruments.deletedAt),
        ),
      )
      .limit(1);
    if (!mine) throw new BenefitError("instrument_not_yours");
    if (mine.accountType !== "benefit") throw new BenefitError("not_benefit");
    const row = await createTransaction(tx, actor, {
      kind: "benefit_credit",
      amountMinor: data.amountMinor,
      purchaseDate: data.date,
      instrumentId: data.instrumentId,
      performedByHolderId: mine.holderId,
      description: data.description || undefined,
      idempotencyKey,
    });
    return { id: row.id, created: true };
  });
}

// As últimas recargas dos VRs da pessoa.
export async function listBenefitCredits(tx: Tx, memberId: string, limit = 6) {
  return tx
    .select({
      id: transactions.id,
      amountMinor: transactions.amountMinor,
      date: transactions.purchaseDate,
      name: instruments.name,
    })
    .from(transactions)
    .innerJoin(instruments, eq(instruments.id, transactions.instrumentId))
    .innerJoin(holders, eq(holders.id, instruments.holderId))
    .where(
      and(
        eq(transactions.kind, "benefit_credit"),
        eq(holders.memberId, memberId),
        isNull(transactions.deletedAt),
      ),
    )
    .orderBy(desc(transactions.purchaseDate), desc(transactions.id))
    .limit(limit);
}

// Desfazer uma recarga (exclusão lógica), só de quem a lançou.
export async function deleteBenefitCredit(
  db: Db,
  actor: Actor,
  creditId: string,
) {
  if (!validate(creditId)) throw new BenefitError("credit_not_found");
  return withWorkspace(db, actor.workspaceId, async (tx) => {
    const done = await tx
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(transactions.id, creditId),
          eq(transactions.kind, "benefit_credit"),
          eq(transactions.registeredByMemberId, actor.memberId),
          isNull(transactions.deletedAt),
        ),
      )
      .returning({ id: transactions.id });
    if (done.length === 0) throw new BenefitError("credit_not_found");
  });
}
