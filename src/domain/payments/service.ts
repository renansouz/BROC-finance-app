import { and, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  cardProfiles,
  financialAccounts,
  holders,
  instruments,
  members,
  recurrenceRules,
  workspaces,
} from "@/db/schema";
import {
  type Db,
  type Tx,
  withActor,
  withWorkspace,
} from "@/db/with-workspace";
import { newId } from "@/lib/ids";
import { type PaymentKind, paymentKinds } from "./kinds";

// Meio de pagamento: o que a pessoa escolhe ao lançar um gasto ("Crédito
// Renan", "Pix Nicole", "VR"). Por trás, uma conta (de onde sai o dinheiro, com o dono
// que paga a conta) e um instrumento (o que se usa na compra). Quem paga é o que o
// totais por pessoa usam para saber de quem é o gasto.

const shape: Record<
  PaymentKind,
  {
    account: (typeof financialAccounts.$inferInsert)["type"];
    instrument: (typeof instruments.$inferInsert)["type"];
  }
> = {
  pix: { account: "checking", instrument: "pix" },
  debit: { account: "checking", instrument: "debit_card" },
  credit: { account: "credit_liability", instrument: "credit_card" },
  cash: { account: "cash", instrument: "cash" },
  benefit: { account: "benefit", instrument: "benefit_card" },
  other: { account: "checking", instrument: "other" },
};

const input = z.strictObject({
  items: z
    .array(
      z
        .strictObject({
          name: z.string().trim().min(1).max(40),
          kind: z.enum(paymentKinds),
          // Quem paga a conta: só a pessoa, ou dividido (dinheiro dos dois).
          payer: z.enum(["me", "shared"]),
          // Só no crédito, e os dois juntos: serve para saber em qual fatura cai cada
          // compra parcelada (FR-08).
          closingDay: z.number().int().min(1).max(31).optional(),
          dueDay: z.number().int().min(1).max(31).optional(),
        })
        .refine(
          (i) =>
            (i.closingDay === undefined && i.dueDay === undefined) ||
            (i.kind === "credit" &&
              i.closingDay !== undefined &&
              i.dueDay !== undefined),
          "fechamento e vencimento só no crédito, os dois juntos",
        ),
    )
    .min(1)
    .max(12),
});

export class PaymentError extends Error {
  constructor(
    readonly code:
      | "member_not_found"
      | "shared_needs_family"
      | "method_not_found"
      | "name_taken"
      | "last_method",
  ) {
    super(code);
  }
}

// Cada pessoa cadastra os próprios meios: actorMemberId é quem está usando o
// app, e vem da sessão. "me" = conta só dela; "shared" = conta dos dois, sem dono.
export async function createPaymentMethods(
  db: Db,
  workspaceId: string,
  actorMemberId: string,
  raw: unknown,
) {
  if (!validate(actorMemberId)) throw new PaymentError("member_not_found");
  const { items } = input.parse(raw);
  return withWorkspace(db, workspaceId, async (tx) => {
    const [house] = await tx
      .select({ currency: workspaces.currency, kind: workspaces.kind })
      .from(workspaces);
    // O RLS só deixa ver portadores desta casa: alguém de outra casa não aparece.
    const [holder] = await tx
      .select({ id: holders.id })
      .from(holders)
      .where(
        and(eq(holders.memberId, actorMemberId), isNull(holders.deletedAt)),
      )
      .limit(1);
    if (!house || !holder) throw new PaymentError("member_not_found");
    if (
      house.kind === "individual" &&
      items.some((i) => i.payer === "shared")
    ) {
      throw new PaymentError("shared_needs_family");
    }
    const created: string[] = [];
    for (const item of items) {
      const accountId = newId();
      const instrumentId = newId();
      const s = shape[item.kind];
      const mine = item.payer === "me";
      await tx.insert(financialAccounts).values({
        id: accountId,
        workspaceId,
        name: item.name,
        type: s.account,
        ownership: mine ? "individual" : "shared",
        ownerMemberId: mine ? actorMemberId : null,
        restricted: item.kind === "benefit",
        currency: house.currency,
      });
      await tx.insert(instruments).values({
        id: instrumentId,
        workspaceId,
        accountId,
        holderId: holder.id,
        name: item.name,
        type: s.instrument,
      });
      if (item.closingDay !== undefined && item.dueDay !== undefined) {
        await tx.insert(cardProfiles).values({
          id: newId(),
          workspaceId,
          accountId,
          closingDay: item.closingDay,
          dueDay: item.dueDay,
        });
      }
      created.push(instrumentId);
    }
    return created;
  });
}

export function listPaymentMethods(tx: Tx) {
  return tx
    .select({
      instrumentId: instruments.id,
      name: instruments.name,
      instrumentType: instruments.type,
      holderId: instruments.holderId,
      accountId: financialAccounts.id,
      accountType: financialAccounts.type,
      ownership: financialAccounts.ownership,
      restricted: financialAccounts.restricted,
      payerMemberId: members.id,
      payerName: members.displayName,
    })
    .from(instruments)
    .innerJoin(
      financialAccounts,
      eq(financialAccounts.id, instruments.accountId),
    )
    .leftJoin(members, eq(members.id, financialAccounts.ownerMemberId))
    .where(
      and(isNull(instruments.deletedAt), isNull(financialAccounts.deletedAt)),
    )
    .orderBy(instruments.id);
}

// Os meios de uma pessoa (os que ela pode escolher ao anotar um gasto).
export function listMyPaymentMethods(tx: Tx, memberId: string) {
  return tx
    .select({
      instrumentId: instruments.id,
      name: instruments.name,
      instrumentType: instruments.type,
    })
    .from(instruments)
    .innerJoin(holders, eq(holders.id, instruments.holderId))
    .where(and(isNull(instruments.deletedAt), eq(holders.memberId, memberId)))
    .orderBy(instruments.id);
}

const nameSchema = z.string().trim().min(1).max(40);
const same = (a: string) => a.trim().toLocaleLowerCase("pt-BR");

type Actor = { workspaceId: string; memberId: string };

// Os meios da própria pessoa; o que é de outra pessoa não existe para quem pede.
async function mineOf(tx: Tx, actor: Actor, instrumentId: string) {
  if (!validate(instrumentId)) throw new PaymentError("method_not_found");
  const all = await tx
    .select({
      id: instruments.id,
      name: instruments.name,
      accountId: instruments.accountId,
    })
    .from(instruments)
    .innerJoin(holders, eq(holders.id, instruments.holderId))
    .where(
      and(isNull(instruments.deletedAt), eq(holders.memberId, actor.memberId)),
    );
  const row = all.find((m) => m.id === instrumentId);
  if (!row) throw new PaymentError("method_not_found");
  return { row, all };
}

// Renomear muda o nome do meio e o da conta por trás; os gastos antigos seguem ligados.
export async function renamePaymentMethod(
  db: Db,
  actor: Actor,
  instrumentId: string,
  rawName: string,
): Promise<void> {
  const name = nameSchema.parse(rawName);
  await withActor(db, actor, async (tx) => {
    const { row, all } = await mineOf(tx, actor, instrumentId);
    if (all.some((m) => m.id !== row.id && same(m.name) === same(name)))
      throw new PaymentError("name_taken");
    await tx
      .update(instruments)
      .set({ name })
      .where(eq(instruments.id, row.id));
    await tx
      .update(financialAccounts)
      .set({ name })
      .where(eq(financialAccounts.id, row.accountId));
  });
}

// Excluir não apaga: os gastos antigos continuam com o nome que tinham. O meio só
// some das escolhas. Nunca deixa a pessoa sem nenhum meio para anotar gastos.
export async function deletePaymentMethod(
  db: Db,
  actor: Actor,
  instrumentId: string,
): Promise<void> {
  await withActor(db, actor, async (tx) => {
    const { row, all } = await mineOf(tx, actor, instrumentId);
    if (all.length <= 1) throw new PaymentError("last_method");
    await tx
      .update(instruments)
      .set({ deletedAt: sql`now()` })
      .where(eq(instruments.id, row.id));
    // Conta fixa que usava este meio volta a não ter um padrão.
    await tx
      .update(recurrenceRules)
      .set({ instrumentId: null })
      .where(eq(recurrenceRules.instrumentId, row.id));
  });
}
