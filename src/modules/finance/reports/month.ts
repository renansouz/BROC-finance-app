import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  categories,
  installments,
  members,
  plannedBills,
  plannedIncomes,
  transactions,
} from "@/core/db/schema";
import type { Tx } from "@/core/db/with-workspace";
import { addMonths, daysInMonth } from "@/lib/dates";
import { listStatements } from "@/modules/finance/credit/statements";

// Month close: spending by category and person vs the previous month, plus what's
// still due. Purchases count in their own month (never installments), refunds in
// the month they happen. No debt math between people.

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
    billsMinor: number; // bills still to pay
    billsPaidMinor: number; // bills already paid (real amount)
    billsOverdueMinor: number; // to pay, due before today
    billsOverdueCount: number;
    statementsMinor: number;
    totalMinor: number;
  };
  forecast: {
    hasIncome: boolean; // any income for the month, even skipped
    incomeMinor: number; // to receive + received, skipped excluded
    incomeReceivedMinor: number;
    spentMinor: number; // month spending, paid bills and card purchases included
    billsToPayMinor: number; // bills still to pay
    installmentsMinor: number; // installments from earlier purchases due this month
    leftMinor: number; // negative means short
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
  today?: string,
): Promise<MonthSummary> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new RangeError("invalid month");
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
      planned: sql<string>`coalesce(sum(${plannedBills.amountMinor}) filter (where ${plannedBills.status} = 'planned'), 0)`,
      paid: sql<string>`coalesce(sum(${plannedBills.amountMinor}) filter (where ${plannedBills.status} = 'paid'), 0)`,
      overdue: sql<string>`coalesce(sum(${plannedBills.amountMinor}) filter (where ${plannedBills.status} = 'planned' and ${today ?? null}::date is not null and ${plannedBills.dueDate} < ${today ?? null}::date), 0)`,
      overdueCount: sql<string>`count(*) filter (where ${plannedBills.status} = 'planned' and ${today ?? null}::date is not null and ${plannedBills.dueDate} < ${today ?? null}::date)`,
    })
    .from(plannedBills)
    .where(
      and(
        eq(plannedBills.month, `${month}-01`),
        isNull(plannedBills.deletedAt),
      ),
    );
  const [y, mo] = month.split("-").map(Number) as [number, number];
  const last = `${month}-${String(daysInMonth(y, mo)).padStart(2, "0")}`;
  const statements = (await listStatements(tx, `${month}-01`)).filter(
    (s) => s.dueDate <= last,
  );
  const billsMinor = Number(bills?.planned ?? 0);
  const statementsMinor = statements.reduce(
    (sum, s) => sum + Math.max(0, s.totalMinor - s.paidMinor),
    0,
  );

  const [inc] = await tx
    .select({
      count: sql<string>`count(*)`,
      total: sql<string>`coalesce(sum(${plannedIncomes.amountMinor}) filter (where ${plannedIncomes.status} <> 'skipped'), 0)`,
      received: sql<string>`coalesce(sum(${plannedIncomes.amountMinor}) filter (where ${plannedIncomes.status} = 'received'), 0)`,
    })
    .from(plannedIncomes)
    .where(
      and(
        eq(plannedIncomes.month, `${month}-01`),
        isNull(plannedIncomes.deletedAt),
      ),
    );
  // Installments from earlier purchases due this month and not paid yet.
  // The full statement isn't used: this month's purchases are already in spent.
  const [carry] = await tx
    .select({
      value: sql<string>`coalesce(sum(${installments.amountMinor}), 0)`,
    })
    .from(installments)
    .innerJoin(transactions, eq(transactions.id, installments.purchaseId))
    .where(
      and(
        isNull(installments.deletedAt),
        isNull(installments.settledDate),
        isNull(transactions.deletedAt),
        sql`${installments.dueDate} >= ${`${month}-01`}::date and ${installments.dueDate} <= ${last}::date`,
        sql`${transactions.competenceMonth} < ${`${month}-01`}::date`,
      ),
    );
  const incomeMinor = Number(inc?.total ?? 0);
  const installmentsMinor = Number(carry?.value ?? 0);

  return {
    month,
    forecast: {
      hasIncome: Number(inc?.count ?? 0) > 0,
      incomeMinor,
      incomeReceivedMinor: Number(inc?.received ?? 0),
      spentMinor: totalMinor,
      billsToPayMinor: billsMinor,
      installmentsMinor,
      leftMinor: incomeMinor - totalMinor - billsMinor - installmentsMinor,
    },
    totalMinor,
    previousTotalMinor,
    changeMinor: totalMinor - previousTotalMinor,
    byCategory,
    byPerson,
    commitments: {
      billsMinor,
      billsPaidMinor: Number(bills?.paid ?? 0),
      billsOverdueMinor: Number(bills?.overdue ?? 0),
      billsOverdueCount: Number(bills?.overdueCount ?? 0),
      statementsMinor,
      totalMinor: billsMinor + statementsMinor,
    },
  };
}
