import { and, desc, eq, isNull, sql, sum } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  categories,
  holders,
  instruments,
  members,
  transactions,
  workspaces,
} from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { createTransaction } from "@/domain/ledger/service";
import { isValidCalendarDate } from "@/lib/dates";

// Anotar um gasto (E3). Por cima do createTransaction do ledger, que já valida
// conta, categoria e as regras do VR: aqui entram as regras de quem anota.
//  - O meio de pagamento precisa ser da pessoa que anota (S-78).
//  - "De quem é": dividido (da casa), meu, ou de outra pessoa da casa.
//  - A chave do formulário torna o envio idempotente: clique duplo grava uma vez.

const id = z.string().refine((v) => validate(v), "id inválido");

const input = z.strictObject({
  amountMinor: z.number().int().positive(),
  categoryId: id,
  instrumentId: id,
  belongsTo: z.union([z.literal("shared"), z.literal("me"), id]),
  purchaseDate: z.string().refine(isValidCalendarDate, "data inválida"),
  description: z.string().trim().max(140).optional(),
  key: id,
});

export type ExpenseErrorCode =
  | "instrument_not_yours"
  | "member_not_found"
  | "shared_needs_family";

export class ExpenseError extends Error {
  constructor(readonly code: ExpenseErrorCode) {
    super(code);
    this.name = "ExpenseError";
  }
}

type Actor = { workspaceId: string; memberId: string };

export async function recordExpense(
  db: Db,
  actor: Actor,
  raw: unknown,
): Promise<{ id: string; created: boolean }> {
  const data = input.parse(raw);
  const idempotencyKey = `expense:${data.key}`;
  return withWorkspace(db, actor.workspaceId, async (tx) => {
    // Trava curta pela chave: a segunda tentativa espera a primeira e acha o gasto.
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
      .select({ holderId: holders.id })
      .from(instruments)
      .innerJoin(holders, eq(holders.id, instruments.holderId))
      .where(
        and(
          eq(instruments.id, data.instrumentId),
          eq(holders.memberId, actor.memberId),
          isNull(instruments.deletedAt),
        ),
      )
      .limit(1);
    if (!mine) throw new ExpenseError("instrument_not_yours");

    let ownership: "shared" | "individual" = "individual";
    let ownerMemberId: string | undefined = actor.memberId;
    if (data.belongsTo === "shared") {
      const [house] = await tx
        .select({ kind: workspaces.kind })
        .from(workspaces);
      if (house?.kind !== "family")
        throw new ExpenseError("shared_needs_family");
      ownership = "shared";
      ownerMemberId = undefined;
    } else if (data.belongsTo !== "me") {
      const [person] = await tx
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.id, data.belongsTo), isNull(members.deletedAt)))
        .limit(1);
      if (!person) throw new ExpenseError("member_not_found");
      ownerMemberId = person.id;
    }

    const row = await createTransaction(tx, actor, {
      kind: "expense",
      amountMinor: data.amountMinor,
      purchaseDate: data.purchaseDate,
      instrumentId: data.instrumentId,
      performedByHolderId: mine.holderId,
      categoryId: data.categoryId,
      ownership,
      ownerMemberId,
      description: data.description || undefined,
      idempotencyKey,
    });
    return { id: row.id, created: true };
  });
}

// Gastos de um mês (AAAA-MM), do mais novo para o mais antigo, com o total.
export async function listMonth(tx: Tx, month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new RangeError("mês inválido");
  const where = and(
    eq(transactions.kind, "expense"),
    eq(transactions.competenceMonth, `${month}-01`),
    isNull(transactions.deletedAt),
  );
  const items = await tx
    .select({
      id: transactions.id,
      amountMinor: transactions.amountMinor,
      purchaseDate: transactions.purchaseDate,
      description: transactions.description,
      ownership: transactions.ownership,
      ownerName: members.displayName,
      categoryKey: categories.systemKey,
      categoryName: categories.name,
      instrumentName: instruments.name,
    })
    .from(transactions)
    .leftJoin(members, eq(members.id, transactions.ownerMemberId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(instruments, eq(instruments.id, transactions.instrumentId))
    .where(where)
    .orderBy(desc(transactions.purchaseDate), desc(transactions.id));
  const [total] = await tx
    .select({ value: sum(transactions.amountMinor) })
    .from(transactions)
    .where(where);
  return { items, totalMinor: Number(total?.value ?? 0) };
}
