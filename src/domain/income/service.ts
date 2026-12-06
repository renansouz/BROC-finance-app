import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { incomeRules, plannedIncomes } from "@/db/schema";
import {
  type Db,
  type Tx,
  withActor,
  withWorkspace,
} from "@/db/with-workspace";
import { billSchedule } from "@/domain/bills/schedule";
import { ownerFor } from "@/domain/expenses/service";
import { addMonths, isValidCalendarDate } from "@/lib/dates";
import { newId } from "@/lib/ids";

// Receitas previstas: o que se espera receber todo mês (salário, aluguel recebido).
// Servem só para a previsão do Resumo ("vai sobrar ou faltar?"): nada aqui entra no
// ledger nem nos gastos. "Recebi" guarda o valor e a data reais; pular tira da previsão.

type Actor = { workspaceId: string; memberId: string };

export type IncomeErrorCode = "income_not_found" | "income_not_planned";

export class IncomeError extends Error {
  constructor(readonly code: IncomeErrorCode) {
    super(code);
    this.name = "IncomeError";
  }
}

const id = z.string().refine((v) => validate(v), "id inválido");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "mês inválido");

const incomeInput = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    amountMinor: z.number().int().positive(),
    belongsTo: z.union([z.literal("shared"), z.literal("me"), id]),
    receiveDay: z.number().int().min(1).max(31),
    startMonth: month,
    endMonth: month.optional(),
  })
  .refine((v) => !v.endMonth || v.endMonth >= v.startMonth, {
    message: "o fim vem antes do início",
  });

const monthOf = (date: string) => date.slice(0, 7);
const MAX_AHEAD_MONTHS = 12;

// Cria o previsto que falta (mês atual e seguinte, ou até throughMonth), sem duplicar.
export async function ensureIncomesIn(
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
    .from(incomeRules)
    .where(isNull(incomeRules.deletedAt));
  const rows = rules.flatMap((r) =>
    billSchedule({
      dueDay: r.receiveDay,
      startMonth: monthOf(r.startMonth),
      endMonth: r.endMonth ? monthOf(r.endMonth) : undefined,
      fromMonth: from,
      toMonth: to,
    }).map((slot) => ({
      id: newId(),
      workspaceId,
      ruleId: r.id,
      month: `${slot.month}-01`,
      expectedDate: slot.dueDate,
      amountMinor: r.amountMinor,
    })),
  );
  if (rows.length === 0) return;
  await tx.insert(plannedIncomes).values(rows).onConflictDoNothing();
}

export function ensureIncomes(
  db: Db,
  workspaceId: string,
  today: string,
  throughMonth?: string,
) {
  return withWorkspace(db, workspaceId, (tx) =>
    ensureIncomesIn(tx, workspaceId, today, throughMonth),
  );
}

export async function createIncome(
  db: Db,
  actor: Actor,
  raw: unknown,
  today: string,
): Promise<{ id: string }> {
  const data = incomeInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    const owner = await ownerFor(tx, actor, data.belongsTo);
    const ruleId = newId();
    await tx.insert(incomeRules).values({
      id: ruleId,
      workspaceId: actor.workspaceId,
      name: data.name,
      amountMinor: data.amountMinor,
      ownership: owner.ownership,
      ownerMemberId: owner.ownerMemberId ?? null,
      receiveDay: data.receiveDay,
      startMonth: `${data.startMonth}-01`,
      endMonth: data.endMonth ? `${data.endMonth}-01` : null,
      registeredByMemberId: actor.memberId,
    });
    await ensureIncomesIn(tx, actor.workspaceId, today);
    return { id: ruleId };
  });
}

// O previsto de um mês (AAAA-MM), por data esperada. O que já foi recebido continua
// aparecendo mesmo se a regra foi excluída depois.
export async function listIncomes(tx: Tx, m: string) {
  if (!month.safeParse(m).success) throw new RangeError("mês inválido");
  return tx
    .select({
      id: plannedIncomes.id,
      ruleId: plannedIncomes.ruleId,
      name: incomeRules.name,
      expectedDate: plannedIncomes.expectedDate,
      receivedDate: plannedIncomes.receivedDate,
      amountMinor: plannedIncomes.amountMinor,
      status: plannedIncomes.status,
      ownership: incomeRules.ownership,
      ownerMemberId: incomeRules.ownerMemberId,
      registeredByMemberId: incomeRules.registeredByMemberId,
    })
    .from(plannedIncomes)
    .innerJoin(incomeRules, eq(incomeRules.id, plannedIncomes.ruleId))
    .where(
      and(
        eq(plannedIncomes.month, `${m}-01`),
        isNull(plannedIncomes.deletedAt),
      ),
    )
    .orderBy(asc(plannedIncomes.expectedDate), asc(incomeRules.name));
}

// Quem pode alterar: qualquer pessoa se a receita é da casa; se é de uma pessoa, ela e
// quem a cadastrou.
export function canChangeIncome(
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
  if (!validate(ruleId)) throw new IncomeError("income_not_found");
  const [rule] = await tx
    .select({
      ownership: incomeRules.ownership,
      ownerMemberId: incomeRules.ownerMemberId,
      registeredByMemberId: incomeRules.registeredByMemberId,
    })
    .from(incomeRules)
    .where(and(eq(incomeRules.id, ruleId), isNull(incomeRules.deletedAt)))
    .limit(1);
  if (!rule || !canChangeIncome(rule, actor.memberId))
    throw new IncomeError("income_not_found");
}

// Acha a receita do mês pelo id e confere se a pessoa pode mexer nela.
async function plannedOf(tx: Tx, actor: Actor, plannedId: string) {
  if (!validate(plannedId)) throw new IncomeError("income_not_found");
  const [row] = await tx
    .select({
      id: plannedIncomes.id,
      status: plannedIncomes.status,
      ruleId: plannedIncomes.ruleId,
      expectedDate: plannedIncomes.expectedDate,
    })
    .from(plannedIncomes)
    .where(
      and(eq(plannedIncomes.id, plannedId), isNull(plannedIncomes.deletedAt)),
    )
    .limit(1);
  if (!row) throw new IncomeError("income_not_found");
  const [rule] = await tx
    .select({
      ownership: incomeRules.ownership,
      ownerMemberId: incomeRules.ownerMemberId,
      registeredByMemberId: incomeRules.registeredByMemberId,
      amountMinor: incomeRules.amountMinor,
    })
    .from(incomeRules)
    .where(eq(incomeRules.id, row.ruleId))
    .limit(1);
  if (!rule || !canChangeIncome(rule, actor.memberId))
    throw new IncomeError("income_not_found");
  return { ...row, ruleAmountMinor: rule.amountMinor };
}

const receiveInput = z.strictObject({
  plannedId: id,
  amountMinor: z.number().int().positive(),
  receivedDate: z.string().refine(isValidCalendarDate, "data inválida"),
});

export async function receiveIncome(db: Db, actor: Actor, raw: unknown) {
  const data = receiveInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    const row = await plannedOf(tx, actor, data.plannedId);
    if (row.status !== "planned") throw new IncomeError("income_not_planned");
    await tx
      .update(plannedIncomes)
      .set({
        status: "received",
        amountMinor: data.amountMinor,
        receivedDate: data.receivedDate,
      })
      .where(eq(plannedIncomes.id, row.id));
  });
}

// Desfazer o "recebi": volta para previsto, com o valor da regra.
export async function undoIncomeReceived(
  db: Db,
  actor: Actor,
  plannedId: string,
) {
  return withActor(db, actor, async (tx) => {
    const row = await plannedOf(tx, actor, plannedId);
    if (row.status !== "received") throw new IncomeError("income_not_planned");
    await tx
      .update(plannedIncomes)
      .set({
        status: "planned",
        receivedDate: null,
        amountMinor: row.ruleAmountMinor,
      })
      .where(eq(plannedIncomes.id, row.id));
  });
}

export async function setIncomeSkipped(
  db: Db,
  actor: Actor,
  plannedId: string,
  skipped: boolean,
) {
  return withActor(db, actor, async (tx) => {
    const row = await plannedOf(tx, actor, plannedId);
    if (row.status === "received") throw new IncomeError("income_not_planned");
    await tx
      .update(plannedIncomes)
      .set({ status: skipped ? "skipped" : "planned" })
      .where(eq(plannedIncomes.id, row.id));
  });
}

// Mudar a regra muda o que ainda está previsto; o já recebido fica como está.
export async function updateIncome(
  db: Db,
  actor: Actor,
  ruleId: string,
  raw: unknown,
  today: string,
) {
  const data = incomeInput.parse(raw);
  return withActor(db, actor, async (tx) => {
    await ownRule(tx, actor, ruleId);
    const owner = await ownerFor(tx, actor, data.belongsTo);
    await tx
      .update(incomeRules)
      .set({
        name: data.name,
        amountMinor: data.amountMinor,
        ownership: owner.ownership,
        ownerMemberId: owner.ownerMemberId ?? null,
        receiveDay: data.receiveDay,
        startMonth: `${data.startMonth}-01`,
        endMonth: data.endMonth ? `${data.endMonth}-01` : null,
      })
      .where(eq(incomeRules.id, ruleId));
    const open = await tx
      .select({ id: plannedIncomes.id, month: plannedIncomes.month })
      .from(plannedIncomes)
      .where(
        and(
          eq(plannedIncomes.ruleId, ruleId),
          eq(plannedIncomes.status, "planned"),
          isNull(plannedIncomes.deletedAt),
        ),
      );
    for (const row of open) {
      const m = monthOf(row.month);
      const [slot] = billSchedule({
        dueDay: data.receiveDay,
        startMonth: data.startMonth,
        endMonth: data.endMonth,
        fromMonth: m,
        toMonth: m,
      });
      if (!slot) {
        await tx
          .update(plannedIncomes)
          .set({ deletedAt: new Date() })
          .where(eq(plannedIncomes.id, row.id));
      } else {
        await tx
          .update(plannedIncomes)
          .set({ expectedDate: slot.dueDate, amountMinor: data.amountMinor })
          .where(eq(plannedIncomes.id, row.id));
      }
    }
    await ensureIncomesIn(tx, actor.workspaceId, today);
  });
}

export async function deleteIncome(db: Db, actor: Actor, ruleId: string) {
  return withActor(db, actor, async (tx) => {
    await ownRule(tx, actor, ruleId);
    await tx
      .update(incomeRules)
      .set({ deletedAt: new Date() })
      .where(eq(incomeRules.id, ruleId));
    await tx
      .update(plannedIncomes)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(plannedIncomes.ruleId, ruleId),
          ne(plannedIncomes.status, "received"),
          isNull(plannedIncomes.deletedAt),
        ),
      );
  });
}

export async function getIncome(tx: Tx, memberId: string, ruleId: string) {
  if (!validate(ruleId)) return null;
  const [r] = await tx
    .select()
    .from(incomeRules)
    .where(and(eq(incomeRules.id, ruleId), isNull(incomeRules.deletedAt)))
    .limit(1);
  if (!r || !canChangeIncome(r, memberId)) return null;
  const belongsTo =
    r.ownership === "shared"
      ? "shared"
      : r.ownerMemberId === memberId
        ? "me"
        : (r.ownerMemberId as string);
  return {
    id: r.id,
    name: r.name,
    amountMinor: r.amountMinor,
    belongsTo,
    receiveDay: r.receiveDay,
    startMonth: monthOf(r.startMonth),
    endMonth: r.endMonth ? monthOf(r.endMonth) : null,
  };
}

// As regras ativas (para a lista de gerenciar).
export function listIncomeRules(tx: Tx) {
  return tx
    .select()
    .from(incomeRules)
    .where(isNull(incomeRules.deletedAt))
    .orderBy(asc(incomeRules.name));
}
