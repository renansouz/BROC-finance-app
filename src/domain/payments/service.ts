import { and, eq, isNull } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  financialAccounts,
  holders,
  instruments,
  members,
  workspaces,
} from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { newId } from "@/lib/ids";
import { type PaymentKind, paymentKinds } from "./kinds";

// Meio de pagamento (S-76): o que a pessoa escolhe ao lançar um gasto ("Crédito
// Renan", "Pix Nicole", "VR"). Por trás, uma conta (de onde sai o dinheiro, com o dono
// que paga a conta) e um instrumento (o que se usa na compra). Quem paga é o que o
// acerto do mês (S-63) usa para saber a quem se deve.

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
      z.strictObject({
        name: z.string().trim().min(1).max(40),
        kind: z.enum(paymentKinds),
        payerMemberId: z.string().refine((v) => validate(v), "id inválido"),
      }),
    )
    .min(1)
    .max(12),
});

export class PaymentError extends Error {
  constructor(readonly code: "payer_not_found") {
    super(code);
  }
}

export async function createPaymentMethods(
  db: Db,
  workspaceId: string,
  raw: unknown,
) {
  const { items } = input.parse(raw);
  return withWorkspace(db, workspaceId, async (tx) => {
    const [house] = await tx
      .select({ currency: workspaces.currency })
      .from(workspaces);
    const created: string[] = [];
    for (const item of items) {
      // O RLS só deixa ver portadores desta casa: quem paga de outra casa não aparece.
      const [holder] = await tx
        .select({ id: holders.id })
        .from(holders)
        .where(
          and(
            eq(holders.memberId, item.payerMemberId),
            isNull(holders.deletedAt),
          ),
        )
        .limit(1);
      if (!holder) throw new PaymentError("payer_not_found");
      const accountId = newId();
      const instrumentId = newId();
      const s = shape[item.kind];
      await tx.insert(financialAccounts).values({
        id: accountId,
        workspaceId,
        name: item.name,
        type: s.account,
        ownership: "individual",
        ownerMemberId: item.payerMemberId,
        restricted: item.kind === "benefit",
        currency: house?.currency ?? "BRL",
      });
      await tx.insert(instruments).values({
        id: instrumentId,
        workspaceId,
        accountId,
        holderId: holder.id,
        name: item.name,
        type: s.instrument,
      });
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
      accountId: financialAccounts.id,
      accountType: financialAccounts.type,
      restricted: financialAccounts.restricted,
      payerMemberId: members.id,
      payerName: members.displayName,
    })
    .from(instruments)
    .innerJoin(
      financialAccounts,
      eq(financialAccounts.id, instruments.accountId),
    )
    .innerJoin(members, eq(members.id, financialAccounts.ownerMemberId))
    .where(
      and(isNull(instruments.deletedAt), isNull(financialAccounts.deletedAt)),
    )
    .orderBy(instruments.id);
}
