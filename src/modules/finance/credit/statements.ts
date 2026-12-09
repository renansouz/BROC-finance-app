import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import {
  cardProfiles,
  financialAccounts,
  installments,
  instruments,
  transactions,
  transfers,
} from "@/core/db/schema";
import type { Tx } from "@/core/db/with-workspace";
import { installmentSchedule } from "./installments";

// Card statements. Paid-in-full purchases land by closing day, installments carry
// their own statement. Never add the full installment purchase (double count).

export type StatementPurchase = {
  id: string;
  accountId: string;
  cardName: string;
  closingDay: number;
  dueDay: number;
  amountMinor: number;
  purchaseDate: string;
  description: string | null;
  installments: {
    id: string;
    number: number;
    count: number;
    amountMinor: number;
    statementMonth: string;
    dueDate: string;
  }[];
};

export type StatementItem = {
  refund?: true;
  description: string | null;
  amountMinor: number;
  purchaseDate: string;
  number?: number;
  count?: number;
};

export type Statement = {
  accountId: string;
  cardName: string;
  closingDay: number;
  statementMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  totalMinor: number;
  paidMinor: number;
  items: StatementItem[];
};

export type StatementRefund = {
  id: string;
  accountId: string;
  cardName: string;
  closingDay: number;
  dueDay: number;
  refundDate: string;
  description: string | null;
  creditMinor: number;
};

export function buildStatements(
  purchases: readonly StatementPurchase[],
  refunds: readonly StatementRefund[] = [],
): Statement[] {
  const byKey = new Map<string, Statement>();
  const put = (
    p: Pick<StatementPurchase, "accountId" | "cardName" | "closingDay">,
    statementMonth: string,
    dueDate: string,
    item: StatementItem,
  ) => {
    const key = `${p.accountId}|${statementMonth}`;
    let s = byKey.get(key);
    if (!s) {
      s = {
        accountId: p.accountId,
        cardName: p.cardName,
        closingDay: p.closingDay,
        statementMonth,
        dueDate,
        totalMinor: 0,
        paidMinor: 0,
        items: [],
      };
      byKey.set(key, s);
    }
    s.totalMinor += item.amountMinor;
    s.items.push(item);
  };
  for (const p of purchases) {
    if (p.installments.length > 0) {
      for (const i of p.installments) {
        put(p, i.statementMonth, i.dueDate, {
          description: p.description,
          amountMinor: i.amountMinor,
          purchaseDate: p.purchaseDate,
          number: i.number,
          count: i.count,
        });
      }
      continue;
    }
    const [only] = installmentSchedule({
      purchaseDate: p.purchaseDate,
      closingDay: p.closingDay,
      dueDay: p.dueDay,
      amounts: [p.amountMinor],
    });
    if (!only) continue;
    put(p, only.statementMonth, only.dueDate, {
      description: p.description,
      amountMinor: p.amountMinor,
      purchaseDate: p.purchaseDate,
    });
  }
  for (const r of refunds) {
    const [slot] = installmentSchedule({
      purchaseDate: r.refundDate,
      closingDay: r.closingDay,
      dueDay: r.dueDay,
      amounts: [1],
    });
    if (!slot) continue;
    put(r, slot.statementMonth, slot.dueDate, {
      refund: true,
      description: r.description,
      amountMinor: -r.creditMinor,
      purchaseDate: r.refundDate,
    });
  }
  const list = [...byKey.values()];
  for (const s of list) {
    s.items.sort(
      (a, b) =>
        b.purchaseDate.localeCompare(a.purchaseDate) ||
        (a.number ?? 0) - (b.number ?? 0),
    );
  }
  return list.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      a.cardName.localeCompare(b.cardName),
  );
}

export async function listStatements(
  tx: Tx,
  fromDate: string,
): Promise<Statement[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate))
    throw new RangeError("invalid date");
  const rows = await tx
    .select({
      id: transactions.id,
      accountId: financialAccounts.id,
      cardName: financialAccounts.name,
      closingDay: cardProfiles.closingDay,
      dueDay: cardProfiles.dueDay,
      amountMinor: transactions.amountMinor,
      purchaseDate: transactions.purchaseDate,
      description: transactions.description,
    })
    .from(transactions)
    .innerJoin(instruments, eq(instruments.id, transactions.instrumentId))
    .innerJoin(
      financialAccounts,
      eq(financialAccounts.id, transactions.accountId),
    )
    .innerJoin(
      cardProfiles,
      and(
        eq(cardProfiles.accountId, financialAccounts.id),
        isNull(cardProfiles.deletedAt),
      ),
    )
    .where(
      and(
        eq(transactions.kind, "expense"),
        eq(instruments.type, "credit_card"),
        isNull(transactions.deletedAt),
      ),
    );
  const parts = await tx
    .select({
      id: installments.id,
      purchaseId: installments.purchaseId,
      number: installments.number,
      count: installments.count,
      amountMinor: installments.amountMinor,
      statementMonth: installments.statementMonth,
      dueDate: installments.dueDate,
    })
    .from(installments)
    .where(isNull(installments.deletedAt));
  const byPurchase = Map.groupBy(parts, (p) => p.purchaseId);
  const purchases: StatementPurchase[] = rows.map((r) => ({
    ...r,
    installments: (byPurchase.get(r.id) ?? []).map((p) => ({
      id: p.id,
      number: p.number,
      count: p.count,
      amountMinor: p.amountMinor,
      statementMonth: p.statementMonth.slice(0, 7),
      dueDate: p.dueDate,
    })),
  }));
  const paid = await tx
    .select({
      accountId: transfers.toAccountId,
      statementMonth: transfers.statementMonth,
      total: sql<string>`sum(${transfers.amountMinor})`,
    })
    .from(transfers)
    .where(
      and(isNotNull(transfers.statementMonth), isNull(transfers.deletedAt)),
    )
    .groupBy(transfers.toAccountId, transfers.statementMonth);
  const paidBy = new Map(
    paid.map((p) => [
      `${p.accountId}|${String(p.statementMonth).slice(0, 7)}`,
      Number(p.total),
    ]),
  );
  const refundRows = await tx
    .select({
      id: transactions.id,
      reversesId: transactions.reversesId,
      accountId: financialAccounts.id,
      cardName: financialAccounts.name,
      closingDay: cardProfiles.closingDay,
      dueDay: cardProfiles.dueDay,
      amountMinor: transactions.amountMinor,
      refundDate: transactions.purchaseDate,
      description: transactions.description,
    })
    .from(transactions)
    .innerJoin(instruments, eq(instruments.id, transactions.instrumentId))
    .innerJoin(
      financialAccounts,
      eq(financialAccounts.id, transactions.accountId),
    )
    .innerJoin(
      cardProfiles,
      and(
        eq(cardProfiles.accountId, financialAccounts.id),
        isNull(cardProfiles.deletedAt),
      ),
    )
    .where(
      and(
        eq(transactions.kind, "refund"),
        eq(instruments.type, "credit_card"),
        isNull(transactions.deletedAt),
      ),
    );
  // What's still billed: the remaining installments, or the whole purchase.
  const refunds: StatementRefund[] = refundRows.map((r) => {
    const kept = byPurchase.get(r.reversesId ?? "") ?? [];
    const credit =
      kept.length > 0
        ? kept.reduce((sum, k) => sum + Number(k.amountMinor), 0)
        : r.amountMinor;
    return { ...r, creditMinor: credit };
  });
  return buildStatements(purchases, refunds)
    .map((s) => ({
      ...s,
      paidMinor: paidBy.get(`${s.accountId}|${s.statementMonth}`) ?? 0,
    }))
    .filter((s) => s.dueDate >= fromDate);
}
