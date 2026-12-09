import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  cardProfiles,
  categories,
  financialAccounts,
  holders,
  installments,
  instruments,
  members,
  plannedBills,
  recurrenceRules,
  transactions,
  workspaces,
} from "@/core/db/schema";
import { type Db, type Tx, withActor } from "@/core/db/with-workspace";
import { competenceMonth, isValidCalendarDate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import {
  installmentSchedule,
  MAX_INSTALLMENTS,
  splitInstallments,
} from "@/modules/finance/credit/installments";
import { planRefund } from "@/modules/finance/credit/refunds";
import { checkBenefitRules } from "@/modules/finance/ledger/rules";
import {
  createTransaction,
  LedgerError,
} from "@/modules/finance/ledger/service";

// Records an expense on top of the ledger. The method must belong to whoever
// records it, and the form key makes it idempotent.

const id = z.string().refine((v) => validate(v), "invalid id");

const input = z.strictObject({
  amountMinor: z.number().int().positive(),
  categoryId: id,
  instrumentId: id,
  belongsTo: z.union([z.literal("shared"), z.literal("me"), id]),
  purchaseDate: z.string().refine(isValidCalendarDate, "invalid date"),
  description: z.string().trim().max(140).optional(),
  // credit only, 1 = paid in full
  installments: z.number().int().min(1).max(MAX_INSTALLMENTS).default(1),
  key: id,
});

export type ExpenseErrorCode =
  | "expense_not_found"
  | "instrument_not_yours"
  | "member_not_found"
  | "shared_needs_family"
  | "installments_need_credit"
  | "card_profile_missing"
  | "already_refunded"
  | "refund_before_purchase"
  | "expense_refunded";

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
  return withActor(db, actor, (tx) => recordExpenseIn(tx, actor, data));
}

export type ExpenseInput = z.infer<typeof input>;

export async function recordExpenseIn(
  tx: Tx,
  actor: Actor,
  data: ExpenseInput,
): Promise<{ id: string; created: boolean }> {
  const idempotencyKey = `expense:${data.key}`;
  // Short lock on the key: the retry waits and finds the expense.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
  );
  const [existing] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing) return { id: existing.id, created: false };

  const mine = await myHolderFor(tx, actor, data.instrumentId);
  const { ownership, ownerMemberId } = await ownerFor(
    tx,
    actor,
    data.belongsTo,
  );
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
  await writeInstallments(tx, actor.workspaceId, row.id, mine, {
    purchaseDate: data.purchaseDate,
    amountMinor: data.amountMinor,
    count: data.installments,
  });
  return { id: row.id, created: true };
}

async function myHolderFor(tx: Tx, actor: Actor, instrumentId: string) {
  const [mine] = await tx
    .select({
      holderId: holders.id,
      accountId: instruments.accountId,
      type: instruments.type,
    })
    .from(instruments)
    .innerJoin(holders, eq(holders.id, instruments.holderId))
    .where(
      and(
        eq(instruments.id, instrumentId),
        eq(holders.memberId, actor.memberId),
        isNull(instruments.deletedAt),
      ),
    )
    .limit(1);
  if (!mine) throw new ExpenseError("instrument_not_yours");
  return mine;
}

// Rebuilds the installment set. Old rows stay as deleted, 1x just clears.
async function writeInstallments(
  tx: Tx,
  workspaceId: string,
  purchaseId: string,
  instrument: { accountId: string; type: string },
  purchase: { purchaseDate: string; amountMinor: number; count: number },
) {
  await tx
    .update(installments)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(installments.purchaseId, purchaseId),
        isNull(installments.deletedAt),
      ),
    );
  if (purchase.count === 1) return;
  if (instrument.type !== "credit_card")
    throw new ExpenseError("installments_need_credit");
  const [profile] = await tx
    .select({
      closingDay: cardProfiles.closingDay,
      dueDay: cardProfiles.dueDay,
    })
    .from(cardProfiles)
    .where(
      and(
        eq(cardProfiles.accountId, instrument.accountId),
        isNull(cardProfiles.deletedAt),
      ),
    )
    .limit(1);
  if (!profile) throw new ExpenseError("card_profile_missing");
  const amounts = splitInstallments(purchase.amountMinor, purchase.count);
  const schedule = installmentSchedule({
    purchaseDate: purchase.purchaseDate,
    closingDay: profile.closingDay,
    dueDay: profile.dueDay,
    amounts,
  });
  await tx.insert(installments).values(
    schedule.map((p) => ({
      id: newId(),
      workspaceId,
      purchaseId,
      number: p.number,
      count: purchase.count,
      amountMinor: p.amountMinor,
      statementMonth: `${p.statementMonth}-01`,
      dueDate: p.dueDate,
    })),
  );
}

export async function ownerFor(
  tx: Tx,
  actor: Actor,
  belongsTo: string,
): Promise<{
  ownership: "shared" | "individual";
  ownerMemberId: string | undefined;
}> {
  if (belongsTo === "shared") {
    const [house] = await tx.select({ kind: workspaces.kind }).from(workspaces);
    if (house?.kind !== "family") throw new ExpenseError("shared_needs_family");
    return { ownership: "shared", ownerMemberId: undefined };
  }
  if (belongsTo === "me")
    return { ownership: "individual", ownerMemberId: actor.memberId };
  const [person] = await tx
    .select({ id: members.id })
    .from(members)
    .where(and(eq(members.id, belongsTo), isNull(members.deletedAt)))
    .limit(1);
  if (!person) throw new ExpenseError("member_not_found");
  return { ownership: "individual", ownerMemberId: person.id };
}

// Only the recorder can edit or delete. Every other case returns the same error.
const mineToChange = (actor: Actor, id: string) =>
  and(
    eq(transactions.id, id),
    eq(transactions.kind, "expense"),
    eq(transactions.registeredByMemberId, actor.memberId),
    isNull(transactions.deletedAt),
  );

const editInput = input.omit({ key: true });

export async function updateExpense(
  db: Db,
  actor: Actor,
  id: string,
  raw: unknown,
) {
  if (!validate(id)) throw new ExpenseError("expense_not_found");
  const data = editInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    const [current] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(mineToChange(actor, id))
      .limit(1);
    if (!current) throw new ExpenseError("expense_not_found");
    if (await activeRefund(tx, id)) throw new ExpenseError("expense_refunded");
    const mine = await myHolderFor(tx, actor, data.instrumentId);
    const { ownership, ownerMemberId } = await ownerFor(
      tx,
      actor,
      data.belongsTo,
    );
    const [account] = await tx
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, mine.accountId))
      .limit(1);
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(eq(categories.id, data.categoryId), isNull(categories.deletedAt)),
      )
      .limit(1);
    if (!account)
      throw new LedgerError("account_not_found", "account not found");
    if (!category)
      throw new LedgerError("category_not_found", "category not found");
    const check = checkBenefitRules(account, "expense");
    if (!check.ok)
      throw new LedgerError(check.code, `regra do benefício: ${check.code}`);
    const [bill] = await tx
      .select({ id: plannedBills.id, month: plannedBills.month })
      .from(plannedBills)
      .where(
        and(eq(plannedBills.transactionId, id), isNull(plannedBills.deletedAt)),
      )
      .limit(1);
    await tx
      .update(transactions)
      .set({
        amountMinor: data.amountMinor,
        accountId: account.id,
        instrumentId: data.instrumentId,
        performedByHolderId: mine.holderId,
        categoryId: data.categoryId,
        purchaseDate: data.purchaseDate,
        competenceMonth:
          bill?.month ?? `${competenceMonth(data.purchaseDate)}-01`,
        description: data.description || null,
        ownership,
        ownerMemberId: ownerMemberId ?? null,
      })
      .where(eq(transactions.id, id));
    if (bill)
      await tx
        .update(plannedBills)
        .set({ amountMinor: data.amountMinor })
        .where(eq(plannedBills.id, bill.id));
    await writeInstallments(tx, actor.workspaceId, id, mine, {
      purchaseDate: data.purchaseDate,
      amountMinor: data.amountMinor,
      count: data.installments,
    });
  });
}

// Soft delete: gone from lists and totals, the audit stays.
export async function deleteExpense(db: Db, actor: Actor, id: string) {
  if (!validate(id)) throw new ExpenseError("expense_not_found");
  return withActor(db, actor, async (tx) => {
    const done = await tx
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(mineToChange(actor, id))
      .returning({ id: transactions.id });
    if (done.length === 0) throw new ExpenseError("expense_not_found");
    await tx
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(transactions.reversesId, id),
          eq(transactions.kind, "refund"),
          isNull(transactions.deletedAt),
        ),
      );
    await tx
      .update(installments)
      .set({ deletedAt: new Date() })
      .where(
        and(eq(installments.purchaseId, id), isNull(installments.deletedAt)),
      );
    // Deleting a paid bill's expense puts the bill back to planned with the rule amount.
    await tx
      .update(plannedBills)
      .set({
        status: "planned",
        transactionId: null,
        amountMinor: sql`(select ${recurrenceRules.amountMinor} from ${recurrenceRules} where ${recurrenceRules.id} = ${plannedBills.ruleId})`,
      })
      .where(
        and(eq(plannedBills.transactionId, id), isNull(plannedBills.deletedAt)),
      );
  });
}

export async function getExpense(tx: Tx, memberId: string, id: string) {
  if (!validate(id)) return null;
  const [row] = await tx
    .select({
      id: transactions.id,
      amountMinor: transactions.amountMinor,
      categoryId: transactions.categoryId,
      instrumentId: transactions.instrumentId,
      purchaseDate: transactions.purchaseDate,
      description: transactions.description,
      ownership: transactions.ownership,
      ownerMemberId: transactions.ownerMemberId,
    })
    .from(transactions)
    .where(mineToChange({ workspaceId: "", memberId }, id))
    .limit(1);
  if (!row) return null;
  const [parcelado] = await tx
    .select({ count: installments.count })
    .from(installments)
    .where(and(eq(installments.purchaseId, id), isNull(installments.deletedAt)))
    .limit(1);
  const { ownership, ownerMemberId, ...rest } = row;
  const belongsTo =
    ownership === "shared"
      ? "shared"
      : ownerMemberId === memberId
        ? "me"
        : (ownerMemberId ?? "me");
  return {
    ...rest,
    belongsTo,
    installments: parcelado?.count ?? 1,
    refunded: (await activeRefund(tx, id)) !== null,
  };
}

export async function listMonth(tx: Tx, month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new RangeError("invalid month");
  const where = and(
    inArray(transactions.kind, ["expense", "refund"]),
    eq(transactions.competenceMonth, `${month}-01`),
    isNull(transactions.deletedAt),
  );
  const items = await tx
    .select({
      id: transactions.id,
      kind: transactions.kind,
      amountMinor: transactions.amountMinor,
      purchaseDate: transactions.purchaseDate,
      description: transactions.description,
      ownership: transactions.ownership,
      ownerName: members.displayName,
      categoryKey: categories.systemKey,
      categoryName: categories.name,
      instrumentName: instruments.name,
      registeredByMemberId: transactions.registeredByMemberId,
    })
    .from(transactions)
    .leftJoin(members, eq(members.id, transactions.ownerMemberId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(instruments, eq(instruments.id, transactions.instrumentId))
    .where(where)
    .orderBy(desc(transactions.purchaseDate), desc(transactions.id));
  // Refunds reduce the month they happen in.
  const [total] = await tx
    .select({
      value: sql<string>`coalesce(sum(case when ${transactions.kind} = 'refund' then -${transactions.amountMinor} else ${transactions.amountMinor} end), 0)`,
    })
    .from(transactions)
    .where(where);
  return { items, totalMinor: Number(total?.value ?? 0) };
}

// Commitments: unpaid installments by due date. Never part of the month total.
export async function listInstallments(tx: Tx, fromDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate))
    throw new RangeError("invalid date");
  const rows = await tx
    .select({
      id: installments.id,
      purchaseId: installments.purchaseId,
      number: installments.number,
      count: installments.count,
      amountMinor: installments.amountMinor,
      statementMonth: installments.statementMonth,
      dueDate: installments.dueDate,
      settledDate: installments.settledDate,
    })
    .from(installments)
    .where(
      and(isNull(installments.deletedAt), gte(installments.dueDate, fromDate)),
    )
    .orderBy(
      asc(installments.dueDate),
      asc(installments.purchaseId),
      asc(installments.number),
    );
  return rows.map((r) => ({
    ...r,
    statementMonth: r.statementMonth.slice(0, 7),
  }));
}

async function activeRefund(tx: Tx, purchaseId: string) {
  const [row] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.reversesId, purchaseId),
        eq(transactions.kind, "refund"),
        isNull(transactions.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

const refundInput = z.strictObject({
  id,
  refundDate: z.string().refine(isValidCalendarDate, "invalid date"),
  key: id,
});

export async function refundExpense(
  db: Db,
  actor: Actor,
  raw: unknown,
): Promise<{ id: string; created: boolean }> {
  const data = refundInput.parse(raw);
  const idempotencyKey = `refund:${data.key}`;
  return withActor(db, actor, async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
    );
    const [again] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.idempotencyKey, idempotencyKey))
      .limit(1);
    if (again) return { id: again.id, created: false };

    const [purchase] = await tx
      .select()
      .from(transactions)
      .where(mineToChange(actor, data.id))
      .limit(1);
    if (!purchase) throw new ExpenseError("expense_not_found");
    if (await activeRefund(tx, purchase.id))
      throw new ExpenseError("already_refunded");
    if (data.refundDate < purchase.purchaseDate)
      throw new ExpenseError("refund_before_purchase");

    const row = await createTransaction(tx, actor, {
      kind: "refund",
      amountMinor: purchase.amountMinor,
      purchaseDate: data.refundDate,
      instrumentId: purchase.instrumentId ?? undefined,
      accountId: purchase.instrumentId ? undefined : purchase.accountId,
      performedByHolderId: purchase.performedByHolderId ?? undefined,
      categoryId: purchase.categoryId ?? undefined,
      ownership: purchase.ownership,
      ownerMemberId: purchase.ownerMemberId ?? undefined,
      reversesId: purchase.id,
      description: purchase.description ?? undefined,
      idempotencyKey,
    });

    const parts = await tx
      .select({
        id: installments.id,
        statementMonth: installments.statementMonth,
      })
      .from(installments)
      .where(
        and(
          eq(installments.purchaseId, purchase.id),
          isNull(installments.deletedAt),
        ),
      );
    if (parts.length > 0) {
      const [profile] = await tx
        .select({
          closingDay: cardProfiles.closingDay,
          dueDay: cardProfiles.dueDay,
        })
        .from(cardProfiles)
        .where(
          and(
            eq(cardProfiles.accountId, purchase.accountId),
            isNull(cardProfiles.deletedAt),
          ),
        )
        .limit(1);
      if (!profile) throw new ExpenseError("card_profile_missing");
      const plan = planRefund({
        refundDate: data.refundDate,
        ...profile,
        installments: parts.map((p) => ({
          id: p.id,
          statementMonth: p.statementMonth.slice(0, 7),
        })),
      });
      if (plan.voidIds.length > 0) {
        await tx
          .update(installments)
          .set({ deletedAt: new Date() })
          .where(inArray(installments.id, plan.voidIds));
      }
    }
    return { id: row.id, created: true };
  });
}
