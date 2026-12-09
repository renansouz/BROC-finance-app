import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { newId } from "@/lib/ids";
import {
  createBill,
  ensureBills,
  listBills,
  payBill,
} from "@/modules/finance/bills/service";
import { payStatement } from "@/modules/finance/credit/statement-payments";
import {
  recordExpense,
  refundExpense,
} from "@/modules/finance/expenses/service";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/modules/finance/payments/service";
import { monthSummary } from "@/modules/finance/reports/month";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Família Teste",
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const leo = people.find((p) => p.displayName === "Leo");
  const ana = people.find((p) => p.displayName === "Ana");
  if (!leo || !ana) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, leo.memberId, {
    items: [
      { name: "Pix", kind: "pix", payer: "shared" },
      {
        name: "Crédito",
        kind: "credit",
        payer: "me",
        closingDay: 10,
        dueDay: 20,
      },
    ],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const cat = (k: string) => cats.find((c) => c.systemKey === k)?.id as string;
  const actor = { workspaceId, memberId: leo.memberId };
  const inst = (n: string) => methods.find((m) => m.name === n);
  const buy = (extra: Record<string, unknown>) =>
    recordExpense(ctx.db, actor, {
      amountMinor: 1_000,
      categoryId: cat("food"),
      instrumentId: inst("Pix")?.instrumentId,
      belongsTo: "shared",
      purchaseDate: "2026-12-05",
      key: newId(),
      ...extra,
    });
  const summary = (m: string) => read((tx) => monthSummary(tx, m));
  return {
    workspaceId,
    actor,
    ana: ana.memberId,
    cat,
    inst,
    buy,
    summary,
    read,
  };
}

describe("month close: totals by category and by person", () => {
  it("sums by category, largest first, and the total matches", async () => {
    const f = await family();
    await f.buy({ amountMinor: 3_000, categoryId: f.cat("food") });
    await f.buy({ amountMinor: 2_000, categoryId: f.cat("food") });
    await f.buy({ amountMinor: 9_000, categoryId: f.cat("housing") });
    await f.buy({ amountMinor: 500, categoryId: f.cat("leisure") });
    const s = await f.summary("2026-12");
    expect(s.totalMinor).toBe(14_500);
    expect(s.byCategory.map((c) => [c.key, c.totalMinor])).toEqual([
      ["housing", 9_000],
      ["food", 5_000],
      ["leisure", 500],
    ]);
    expect(s.byCategory.reduce((a, c) => a + c.totalMinor, 0)).toBe(
      s.totalMinor,
    );
  });

  it("splits what's the household's from what's each person's", async () => {
    const f = await family();
    await f.buy({ amountMinor: 4_000, belongsTo: "shared" });
    await f.buy({ amountMinor: 1_500, belongsTo: "me" });
    await f.buy({ amountMinor: 700, belongsTo: f.ana });
    const s = await f.summary("2026-12");
    expect(s.byPerson.map((p) => [p.name, p.shared, p.totalMinor])).toEqual([
      [null, true, 4_000],
      ["Leo", false, 1_500],
      ["Ana", false, 700],
    ]);
    expect(s.byPerson.reduce((a, p) => a + p.totalMinor, 0)).toBe(s.totalMinor);
  });

  it("a refund reduces the refund month, in the purchase's category", async () => {
    const f = await family();
    const { id } = await f.buy({
      amountMinor: 8_000,
      categoryId: f.cat("leisure"),
    });
    await refundExpense(ctx.db, f.actor, {
      id,
      refundDate: "2027-01-03",
      key: newId(),
    });
    const dec = await f.summary("2026-12");
    expect(dec.totalMinor).toBe(8_000);
    const jan = await f.summary("2027-01");
    expect(jan.totalMinor).toBe(-8_000);
    expect(jan.byCategory[0]).toMatchObject({
      key: "leisure",
      totalMinor: -8_000,
    });
  });

  it("compares with the previous month", async () => {
    const f = await family();
    await f.buy({ amountMinor: 10_000, purchaseDate: "2026-11-10" });
    await f.buy({ amountMinor: 12_500, purchaseDate: "2026-12-10" });
    const s = await f.summary("2026-12");
    expect(s.previousTotalMinor).toBe(10_000);
    expect(s.changeMinor).toBe(2_500);
    const first = await f.summary("2026-11");
    expect(first.previousTotalMinor).toBe(0);
  });

  it("a month without spending comes back zeroed, no error", async () => {
    const f = await family();
    const s = await f.summary("2026-12");
    expect(s).toMatchObject({ totalMinor: 0, byCategory: [], byPerson: [] });
  });

  it("month commitments: bills to pay and statements due", async () => {
    const f = await family();
    const housing = f.cat("housing");
    await createBill(
      ctx.db,
      f.actor,
      {
        name: "Aluguel",
        amountMinor: 150_000,
        categoryId: housing,
        belongsTo: "shared",
        dueDay: 10,
        startMonth: "2026-12",
      },
      "2026-12-04",
    );
    await createBill(
      ctx.db,
      f.actor,
      {
        name: "Internet",
        amountMinor: 10_000,
        categoryId: housing,
        belongsTo: "shared",
        dueDay: 15,
        startMonth: "2026-12",
      },
      "2026-12-04",
    );
    await f.buy({
      amountMinor: 30_000,
      installments: 3,
      instrumentId: f.inst("Crédito")?.instrumentId,
    });
    let s = await f.summary("2026-12");
    expect(s.commitments.billsMinor).toBe(160_000);
    expect(s.commitments.statementsMinor).toBe(10_000); // parcela 1, vence 20/12
    expect(s.commitments.totalMinor).toBe(170_000);
    const bills = await f.read((tx) => listBills(tx, "2026-12"));
    const rent = bills.find((b) => b.name === "Aluguel");
    await payBill(ctx.db, f.actor, {
      billId: rent?.id,
      instrumentId: f.inst("Pix")?.instrumentId,
      paidDate: "2026-12-04",
      amountMinor: 150_000,
      key: newId(),
    });
    await payStatement(ctx.db, f.actor, {
      cardAccountId: f.inst("Crédito")?.accountId,
      statementMonth: "2026-12",
      fromAccountId: f.inst("Pix")?.accountId,
      amountMinor: 4_000,
      paidDate: "2026-12-04",
      key: newId(),
    });
    s = await f.summary("2026-12");
    expect(s.commitments.billsMinor).toBe(10_000);
    expect(s.commitments.statementsMinor).toBe(6_000);
    await ensureBills(ctx.db, f.workspaceId, "2026-12-04");
  });

  it("another household isn't counted", async () => {
    const a = await family();
    const b = await family();
    await a.buy({ amountMinor: 5_000 });
    expect((await b.summary("2026-12")).totalMinor).toBe(0);
  });

  it("rejects an invalid month", async () => {
    const f = await family();
    await expect(f.summary("2026-13")).rejects.toThrow(RangeError);
  });
});
