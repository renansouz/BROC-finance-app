import { and, asc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  categories,
  holders,
  instruments,
  plannedBills,
  recurrenceRules,
  transactions,
  workspaces,
} from "@/db/schema";
import {
  type Db,
  type Tx,
  withActor,
  withWorkspace,
} from "@/db/with-workspace";
import { ownerFor, recordExpenseIn } from "@/domain/expenses/service";
import { addMonths, isValidCalendarDate, toCalendarDate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { billSchedule } from "./schedule";

// Contas fixas: a regra (recurrence_rules), o previsto de cada mês (planned_bills)
// e o gasto, que só nasce quando a pessoa confirma que pagou. Previsto, realizado e
// liquidado ficam separados: uma conta fixa não conta como paga só porque o mês começou.
// O previsto é gerado para o mês atual e o seguinte, de forma idempotente.

type Actor = { workspaceId: string; memberId: string };

export type BillErrorCode =
  | "bill_not_found"
  | "bill_not_planned"
  | "instrument_not_yours";

export class BillError extends Error {
  constructor(readonly code: BillErrorCode) {
    super(code);
    this.name = "BillError";
  }
}

const id = z.string().refine((v) => validate(v), "id inválido");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "mês inválido");

const billInput = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    amountMinor: z.number().int().positive(),
    amountKind: z.enum(["fixed", "variable"]).default("fixed"),
    categoryId: id,
    instrumentId: id.optional(),
    belongsTo: z.union([z.literal("shared"), z.literal("me"), id]),
    dueDay: z.number().int().min(1).max(31),
    startMonth: month,
    endMonth: month.optional(),
  })
  .refine((v) => !v.endMonth || v.endMonth >= v.startMonth, {
    message: "o fim vem antes do início",
  });

export type BillInput = z.infer<typeof billInput>;

const monthOf = (date: string) => date.slice(0, 7);

// Quantos meses à frente o previsto pode ser gerado a pedido (Resumo de um mês futuro).
const MAX_AHEAD_MONTHS = 12;

// Cria o previsto que falta (mês atual e seguinte, ou até throughMonth quando é
// maior), sem mexer no que já existe.
export async function ensureBillsIn(
  tx: Tx,
  workspaceId: string,
  today: string,
  throughMonth?: string,
) {
  const from = monthOf(today);
  const next = monthOf(addMonths(`${from}-01`, 1));
  const limit = monthOf(addMonths(`${from}-01`, MAX_AHEAD_MONTHS));
  const wanted =
    throughMonth && month.safeParse(throughMonth).success ? throughMonth : next;
  const cap = [wanted, limit].sort()[0] as string;
  const to = [cap, next].sort().at(-1) as string;
  const rules = await tx
    .select()
    .from(recurrenceRules)
    .where(isNull(recurrenceRules.deletedAt));
  const rows = rules.flatMap((r) =>
    billSchedule({
      dueDay: r.dueDay,
      startMonth: monthOf(r.startMonth),
      endMonth: r.endMonth ? monthOf(r.endMonth) : undefined,
      fromMonth: from,
      toMonth: to,
    }).map((slot) => ({
      id: newId(),
      workspaceId,
      ruleId: r.id,
      month: `${slot.month}-01`,
      dueDate: slot.dueDate,
      amountMinor: r.amountMinor,
    })),
  );
  if (rows.length === 0) return;
  // Conflito = já existe (mesmo apagada ou paga): nunca duplica nem ressuscita.
  await tx.insert(plannedBills).values(rows).onConflictDoNothing();
}

export function ensureBills(
  db: Db,
  workspaceId: string,
  today: string,
  throughMonth?: string,
) {
  return withWorkspace(db, workspaceId, (tx) =>
    ensureBillsIn(tx, workspaceId, today, throughMonth),
  );
}

async function ownInstrument(tx: Tx, actor: Actor, instrumentId: string) {
  const [mine] = await tx
    .select({ id: instruments.id })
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
  if (!mine) throw new BillError("instrument_not_yours");
}

export async function createBill(
  db: Db,
  actor: Actor,
  raw: unknown,
  today: string,
): Promise<{ id: string }> {
  const data = billInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    if (data.instrumentId) await ownInstrument(tx, actor, data.instrumentId);
    const owner = await ownerFor(tx, actor, data.belongsTo);
    const ruleId = newId();
    await tx.insert(recurrenceRules).values({
      id: ruleId,
      workspaceId: actor.workspaceId,
      name: data.name,
      amountMinor: data.amountMinor,
      amountKind: data.amountKind,
      categoryId: data.categoryId,
      instrumentId: data.instrumentId ?? null,
      ownership: owner.ownership,
      ownerMemberId: owner.ownerMemberId ?? null,
      dueDay: data.dueDay,
      startMonth: `${data.startMonth}-01`,
      endMonth: data.endMonth ? `${data.endMonth}-01` : null,
      registeredByMemberId: actor.memberId,
    });
    await ensureBillsIn(tx, actor.workspaceId, today);
    return { id: ruleId };
  });
}

// O previsto de um mês (AAAA-MM), por vencimento.
export async function listBills(tx: Tx, m: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new RangeError("mês inválido");
  return tx
    .select({
      id: plannedBills.id,
      ruleId: plannedBills.ruleId,
      name: recurrenceRules.name,
      dueDate: plannedBills.dueDate,
      amountMinor: plannedBills.amountMinor,
      status: plannedBills.status,
      amountKind: recurrenceRules.amountKind,
      categoryId: recurrenceRules.categoryId,
      categoryKey: categories.systemKey,
      categoryName: categories.name,
      instrumentId: recurrenceRules.instrumentId,
      ownership: recurrenceRules.ownership,
      ownerMemberId: recurrenceRules.ownerMemberId,
      registeredByMemberId: recurrenceRules.registeredByMemberId,
    })
    .from(plannedBills)
    .innerJoin(recurrenceRules, eq(recurrenceRules.id, plannedBills.ruleId))
    .leftJoin(categories, eq(categories.id, recurrenceRules.categoryId))
    .where(
      and(
        eq(plannedBills.month, `${m}-01`),
        isNull(plannedBills.deletedAt),
        isNull(recurrenceRules.deletedAt),
      ),
    )
    .orderBy(asc(plannedBills.dueDate), asc(recurrenceRules.name));
}

const payInput = z.strictObject({
  billId: id,
  instrumentId: id,
  paidDate: z.string().refine(isValidCalendarDate, "data inválida"),
  amountMinor: z.number().int().positive(),
  key: id,
});

// Confirmar que pagou: grava o gasto (com o valor real) e marca o previsto como pago,
// numa transação só. A mesma chave não duplica.
export async function payBill(
  db: Db,
  actor: Actor,
  raw: unknown,
): Promise<{ id: string; created: boolean }> {
  const data = payInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`bill:${data.billId}`}, 0))`,
    );
    const [bill] = await tx
      .select({
        id: plannedBills.id,
        status: plannedBills.status,
        transactionId: plannedBills.transactionId,
        month: plannedBills.month,
        ruleId: plannedBills.ruleId,
        amountKind: recurrenceRules.amountKind,
        name: recurrenceRules.name,
        categoryId: recurrenceRules.categoryId,
        ownership: recurrenceRules.ownership,
        ownerMemberId: recurrenceRules.ownerMemberId,
      })
      .from(plannedBills)
      .innerJoin(recurrenceRules, eq(recurrenceRules.id, plannedBills.ruleId))
      .where(
        and(
          eq(plannedBills.id, data.billId),
          isNull(plannedBills.deletedAt),
          isNull(recurrenceRules.deletedAt),
        ),
      )
      .limit(1);
    if (!bill) throw new BillError("bill_not_found");
    // Reenvio da mesma chave depois de pago: devolve o gasto que já existe.
    if (bill.status === "paid" && bill.transactionId) {
      const [same] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.id, bill.transactionId),
            eq(transactions.idempotencyKey, `expense:${data.key}`),
          ),
        )
        .limit(1);
      if (same) return { id: same.id, created: false };
    }
    if (bill.status !== "planned") throw new BillError("bill_not_planned");
    const belongsTo =
      bill.ownership === "shared"
        ? "shared"
        : bill.ownerMemberId === actor.memberId
          ? "me"
          : (bill.ownerMemberId ?? "me");
    let expense: { id: string; created: boolean };
    try {
      expense = await recordExpenseIn(tx, actor, {
        amountMinor: data.amountMinor,
        categoryId: bill.categoryId,
        instrumentId: data.instrumentId,
        belongsTo,
        purchaseDate: data.paidDate,
        description: bill.name,
        installments: 1,
        key: data.key,
      });
    } catch (err) {
      if ((err as { code?: string }).code === "instrument_not_yours")
        throw new BillError("instrument_not_yours");
      throw err;
    }
    // O gasto conta no mês do vencimento, mesmo pago antes: o Resumo do mês bate com
    // a lista de contas dele.
    await tx
      .update(transactions)
      .set({ competenceMonth: bill.month })
      .where(eq(transactions.id, expense.id));
    await tx
      .update(plannedBills)
      .set({
        status: "paid",
        transactionId: expense.id,
        amountMinor: data.amountMinor,
      })
      .where(eq(plannedBills.id, bill.id));
    // Valor variável: o último valor pago vira o previsto dos meses que ainda faltam.
    if (bill.amountKind === "variable") {
      await tx
        .update(recurrenceRules)
        .set({ amountMinor: data.amountMinor })
        .where(eq(recurrenceRules.id, bill.ruleId));
      await tx
        .update(plannedBills)
        .set({ amountMinor: data.amountMinor })
        .where(
          and(
            eq(plannedBills.ruleId, bill.ruleId),
            eq(plannedBills.status, "planned"),
            gt(plannedBills.month, bill.month),
            isNull(plannedBills.deletedAt),
          ),
        );
    }
    return expense;
  });
}

// Pular o mês (a conta não vem este mês) e desfazer. Só enquanto não foi paga.
export async function setBillSkipped(
  db: Db,
  actor: Actor,
  billId: string,
  skipped: boolean,
) {
  if (!validate(billId)) throw new BillError("bill_not_found");
  return withActor(db, actor, async (tx) => {
    const [bill] = await tx
      .select({ status: plannedBills.status })
      .from(plannedBills)
      .where(and(eq(plannedBills.id, billId), isNull(plannedBills.deletedAt)))
      .limit(1);
    if (!bill) throw new BillError("bill_not_found");
    const from = skipped ? "planned" : "skipped";
    if (bill.status !== from) throw new BillError("bill_not_planned");
    await tx
      .update(plannedBills)
      .set({ status: skipped ? "skipped" : "planned" })
      .where(eq(plannedBills.id, billId));
  });
}

// Quem pode alterar ou excluir a regra: qualquer pessoa da casa se a conta é da casa
// (compartilhada); se é de uma pessoa, ela e quem a criou.
export function canChangeRule(
  rule: {
    ownership: string;
    ownerMemberId: string | null;
    registeredByMemberId: string;
  },
  memberId: string,
) {
  return (
    rule.ownership === "shared" ||
    rule.ownerMemberId === memberId ||
    rule.registeredByMemberId === memberId
  );
}

async function ownRule(tx: Tx, actor: Actor, ruleId: string) {
  if (!validate(ruleId)) throw new BillError("bill_not_found");
  const [rule] = await tx
    .select({
      ownership: recurrenceRules.ownership,
      ownerMemberId: recurrenceRules.ownerMemberId,
      registeredByMemberId: recurrenceRules.registeredByMemberId,
    })
    .from(recurrenceRules)
    .where(
      and(eq(recurrenceRules.id, ruleId), isNull(recurrenceRules.deletedAt)),
    )
    .limit(1);
  if (!rule || !canChangeRule(rule, actor.memberId))
    throw new BillError("bill_not_found");
}

// Mudar a regra muda o previsto que ainda não foi pago nem pulado; o que já foi pago
// fica como está. Mês fora do novo início e fim sai do previsto.
export async function updateBill(
  db: Db,
  actor: Actor,
  ruleId: string,
  raw: unknown,
  today: string,
) {
  const data = billInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    await ownRule(tx, actor, ruleId);
    if (data.instrumentId) await ownInstrument(tx, actor, data.instrumentId);
    const owner = await ownerFor(tx, actor, data.belongsTo);
    await tx
      .update(recurrenceRules)
      .set({
        name: data.name,
        amountMinor: data.amountMinor,
        amountKind: data.amountKind,
        categoryId: data.categoryId,
        instrumentId: data.instrumentId ?? null,
        ownership: owner.ownership,
        ownerMemberId: owner.ownerMemberId ?? null,
        dueDay: data.dueDay,
        startMonth: `${data.startMonth}-01`,
        endMonth: data.endMonth ? `${data.endMonth}-01` : null,
      })
      .where(eq(recurrenceRules.id, ruleId));
    const open = await tx
      .select({ id: plannedBills.id, month: plannedBills.month })
      .from(plannedBills)
      .where(
        and(
          eq(plannedBills.ruleId, ruleId),
          eq(plannedBills.status, "planned"),
          isNull(plannedBills.deletedAt),
        ),
      );
    for (const row of open) {
      const m = monthOf(row.month);
      const [slot] = billSchedule({
        dueDay: data.dueDay,
        startMonth: data.startMonth,
        endMonth: data.endMonth,
        fromMonth: m,
        toMonth: m,
      });
      if (!slot) {
        await tx
          .update(plannedBills)
          .set({ deletedAt: new Date() })
          .where(eq(plannedBills.id, row.id));
      } else {
        await tx
          .update(plannedBills)
          .set({ dueDate: slot.dueDate, amountMinor: data.amountMinor })
          .where(eq(plannedBills.id, row.id));
      }
    }
    await ensureBillsIn(tx, actor.workspaceId, today);
  });
}

// Excluir a regra: o previsto que sobrou some; o que já foi pago (e virou gasto) fica.
export async function deleteBill(db: Db, actor: Actor, ruleId: string) {
  return withActor(db, actor, async (tx) => {
    await ownRule(tx, actor, ruleId);
    await tx
      .update(recurrenceRules)
      .set({ deletedAt: new Date() })
      .where(eq(recurrenceRules.id, ruleId));
    await tx
      .update(plannedBills)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(plannedBills.ruleId, ruleId),
          ne(plannedBills.status, "paid"),
          isNull(plannedBills.deletedAt),
        ),
      );
  });
}

// Uma regra para o formulário de edição, para quem pode alterá-la.
export async function getBill(tx: Tx, memberId: string, ruleId: string) {
  if (!validate(ruleId)) return null;
  const [r] = await tx
    .select()
    .from(recurrenceRules)
    .where(
      and(eq(recurrenceRules.id, ruleId), isNull(recurrenceRules.deletedAt)),
    )
    .limit(1);
  if (!r || !canChangeRule(r, memberId)) return null;
  const belongsTo =
    r.ownership === "shared"
      ? "shared"
      : r.ownerMemberId === memberId
        ? "me"
        : (r.ownerMemberId ?? "me");
  return {
    id: r.id,
    name: r.name,
    amountMinor: r.amountMinor,
    amountKind: r.amountKind as "fixed" | "variable",
    categoryId: r.categoryId,
    instrumentId: r.instrumentId,
    belongsTo,
    dueDay: r.dueDay,
    startMonth: r.startMonth.slice(0, 7),
    endMonth: r.endMonth ? r.endMonth.slice(0, 7) : null,
  };
}

// "Hoje" no fuso da casa, para a geração do previsto.
export async function houseToday(tx: Tx): Promise<string> {
  const [w] = await tx.select({ tz: workspaces.timezone }).from(workspaces);
  return toCalendarDate(new Date(), w?.tz ?? "America/Sao_Paulo");
}
