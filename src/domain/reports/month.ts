import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { categories, members, plannedBills, transactions } from "@/db/schema";
import type { Tx } from "@/db/with-workspace";
import { listStatements } from "@/domain/credit/statements";
import { addMonths, daysInMonth } from "@/lib/dates";

// Fechamento do mês (E6): o consumo do mês por categoria e por pessoa, comparado com o
// mês anterior, e o que ainda vence no mês. O consumo é a compra no mês dela (nunca as
// parcelas); o estorno desconta no mês em que foi feito. Não calcula dívida entre as
// pessoas (S-84): só mostra quanto cada um e a casa gastaram.

export type CategoryTotal = {
  categoryId: string | null;
  key: string | null;
  name: string | null;
  totalMinor: number;
};
export type PersonTotal = {
  memberId: string | null;
  name: string | null;
  shared: boolean;
  totalMinor: number;
};
export type MonthSummary = {
  month: string;
  totalMinor: number;
  previousTotalMinor: number;
  changeMinor: number;
  byCategory: CategoryTotal[];
  byPerson: PersonTotal[];
  commitments: {
    billsMinor: number;
    statementsMinor: number;
    totalMinor: number;
  };
};

const signed = sql<string>`sum(case when ${transactions.kind} = 'refund' then -${transactions.amountMinor} else ${transactions.amountMinor} end)`;
const inMonth = (m: string) =>
  and(
    inArray(transactions.kind, ["expense", "refund"]),
    eq(transactions.competenceMonth, `${m}-01`),
    isNull(transactions.deletedAt),
  );

async function totalOf(tx: Tx, m: string) {
  const [row] = await tx
    .select({ value: signed })
    .from(transactions)
    .where(inMonth(m));
  return Number(row?.value ?? 0);
}

export async function monthSummary(
  tx: Tx,
  month: string,
): Promise<MonthSummary> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new RangeError("mês inválido");
  const previous = addMonths(`${month}-01`, -1).slice(0, 7);

  const cats = await tx
    .select({
      categoryId: transactions.categoryId,
      key: categories.systemKey,
      name: categories.name,
      value: signed,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(inMonth(month))
    .groupBy(transactions.categoryId, categories.systemKey, categories.name);
  const byCategory: CategoryTotal[] = cats
    .map((c) => ({
      categoryId: c.categoryId,
      key: c.key,
      name: c.name,
      totalMinor: Number(c.value),
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor);

  const people = await tx
    .select({
      ownership: transactions.ownership,
      memberId: transactions.ownerMemberId,
      name: members.displayName,
      value: signed,
    })
    .from(transactions)
    .leftJoin(members, eq(members.id, transactions.ownerMemberId))
    .where(inMonth(month))
    .groupBy(
      transactions.ownership,
      transactions.ownerMemberId,
      members.displayName,
    );
  const byPerson: PersonTotal[] = people
    .map((p) => ({
      memberId: p.memberId,
      name: p.ownership === "shared" ? null : p.name,
      shared: p.ownership === "shared",
      totalMinor: Number(p.value),
    }))
    .sort(
      (a, b) =>
        b.totalMinor - a.totalMinor ||
        (a.name ?? "").localeCompare(b.name ?? ""),
    );

  const totalMinor = await totalOf(tx, month);
  const previousTotalMinor = await totalOf(tx, previous);

  const [bills] = await tx
    .select({
      value: sql<string>`coalesce(sum(${plannedBills.amountMinor}), 0)`,
    })
    .from(plannedBills)
    .where(
      and(
        eq(plannedBills.month, `${month}-01`),
        eq(plannedBills.status, "planned"),
        isNull(plannedBills.deletedAt),
      ),
    );
  const [y, mo] = month.split("-").map(Number) as [number, number];
  const last = `${month}-${String(daysInMonth(y, mo)).padStart(2, "0")}`;
  const statements = (await listStatements(tx, `${month}-01`)).filter(
    (s) => s.dueDate <= last,
  );
  const billsMinor = Number(bills?.value ?? 0);
  const statementsMinor = statements.reduce(
    (sum, s) => sum + Math.max(0, s.totalMinor - s.paidMinor),
    0,
  );

  return {
    month,
    totalMinor,
    previousTotalMinor,
    changeMinor: totalMinor - previousTotalMinor,
    byCategory,
    byPerson,
    commitments: {
      billsMinor,
      statementsMinor,
      totalMinor: billsMinor + statementsMinor,
    },
  };
}
