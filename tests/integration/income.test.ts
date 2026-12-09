import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { newId } from "@/lib/ids";
import { createBill } from "@/modules/finance/bills/service";
import { recordExpense } from "@/modules/finance/expenses/service";
import {
  createIncome,
  deleteIncome,
  ensureIncomes,
  listIncomes,
  receiveIncome,
  setIncomeSkipped,
  undoIncomeReceived,
  updateIncome,
} from "@/modules/finance/income/service";
import {
  createPaymentMethods,
  listMyPaymentMethods,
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

const TODAY = "2026-12-04";

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? "erro";
  }
  return "ok";
}

async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Família",
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const leo = people.find((p) => p.displayName === "Leo")?.memberId;
  const ana = people.find((p) => p.displayName === "Ana")?.memberId;
  if (!leo || !ana) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, leo, {
    items: [{ name: "Pix Leo", kind: "pix", payer: "me" }],
  });
  const pix = (await read((tx) => listMyPaymentMethods(tx, leo)))[0]
    ?.instrumentId as string;
  const cat = (await read((tx) => listCategories(tx)))[0]?.id as string;
  const actor = { workspaceId, memberId: leo };
  const anaActor = { workspaceId, memberId: ana };
  const make = (over: Record<string, unknown> = {}) =>
    createIncome(
      ctx.db,
      actor,
      {
        name: "Salário",
        amountMinor: 500_000,
        belongsTo: "me",
        receiveDay: 5,
        startMonth: "2026-12",
        ...over,
      },
      TODAY,
    );
  return {
    workspaceId,
    actor,
    anaActor,
    pix,
    cat,
    make,
    list: (m: string) => read((tx) => listIncomes(tx, m)),
    summary: (m: string, today = TODAY) =>
      read((tx) => monthSummary(tx, m, today)),
  };
}

describe("expected income", () => {
  it("generates this month and next, without duplicating", async () => {
    const f = await family();
    await f.make();
    expect((await f.list("2026-12")).map((i) => i.expectedDate)).toEqual([
      "2026-12-05",
    ]);
    expect(await f.list("2027-01")).toHaveLength(1);
    expect(await f.list("2027-02")).toEqual([]);
    await ensureIncomes(ctx.db, f.workspaceId, TODAY, "2027-03");
    await ensureIncomes(ctx.db, f.workspaceId, TODAY, "2027-03");
    expect(await f.list("2027-03")).toHaveLength(1);
  });

  it("received: stores the real amount and date; undo goes back to expected", async () => {
    const f = await family();
    await f.make();
    const [inc] = await f.list("2026-12");
    await receiveIncome(ctx.db, f.actor, {
      plannedId: inc?.id,
      amountMinor: 510_000,
      receivedDate: "2026-12-05",
    });
    expect((await f.list("2026-12"))[0]).toMatchObject({
      status: "received",
      amountMinor: 510_000,
      receivedDate: "2026-12-05",
    });
    expect(
      await codeOf(
        receiveIncome(ctx.db, f.actor, {
          plannedId: inc?.id,
          amountMinor: 1,
          receivedDate: "2026-12-05",
        }),
      ),
    ).toBe("income_not_planned");
    await undoIncomeReceived(ctx.db, f.actor, inc?.id as string);
    expect((await f.list("2026-12"))[0]).toMatchObject({
      status: "planned",
      amountMinor: 500_000,
      receivedDate: null,
    });
  });

  it("doesn't become an expense or touch the month's spending", async () => {
    const f = await family();
    await f.make();
    const [inc] = await f.list("2026-12");
    await receiveIncome(ctx.db, f.actor, {
      plannedId: inc?.id,
      amountMinor: 500_000,
      receivedDate: "2026-12-05",
    });
    expect((await f.summary("2026-12")).totalMinor).toBe(0);
  });

  it("skipping removes it from the forecast and can be undone", async () => {
    const f = await family();
    await f.make();
    const [inc] = await f.list("2026-12");
    await setIncomeSkipped(ctx.db, f.actor, inc?.id as string, true);
    expect((await f.summary("2026-12")).forecast.incomeMinor).toBe(0);
    await setIncomeSkipped(ctx.db, f.actor, inc?.id as string, false);
    expect((await f.summary("2026-12")).forecast.incomeMinor).toBe(500_000);
  });

  it("expected leftover = income - month spending - bills to pay - older installments", async () => {
    const f = await family();
    await f.make();
    await createBill(
      ctx.db,
      f.actor,
      {
        name: "Aluguel",
        amountMinor: 150_000,
        categoryId: f.cat,
        belongsTo: "shared",
        dueDay: 10,
        startMonth: "2026-12",
      },
      TODAY,
    );
    await recordExpense(ctx.db, f.actor, {
      key: newId(),
      amountMinor: 20_000,
      categoryId: f.cat,
      instrumentId: f.pix,
      belongsTo: "me",
      purchaseDate: "2026-12-02",
      installments: 1,
    });
    const s = await f.summary("2026-12");
    expect(s.forecast).toMatchObject({
      incomeMinor: 500_000,
      leftMinor: 500_000 - 20_000 - 150_000,
      hasIncome: true,
    });
  });

  it("with no income at all, says there's no forecast", async () => {
    const f = await family();
    expect((await f.summary("2026-12")).forecast.hasIncome).toBe(false);
  });

  it("personal income: only its owner edits; household income, anyone; outsiders can't see it", async () => {
    const f = await family();
    const mine = await f.make({ name: "Freela" });
    const shared = await f.make({
      name: "Aluguel recebido",
      belongsTo: "shared",
    });
    const change = {
      name: "X",
      amountMinor: 1000,
      belongsTo: "shared",
      receiveDay: 1,
      startMonth: "2026-12",
    };
    expect(
      await codeOf(updateIncome(ctx.db, f.anaActor, mine.id, change, TODAY)),
    ).toBe("income_not_found");
    await updateIncome(ctx.db, f.anaActor, shared.id, change, TODAY);
    expect(await codeOf(deleteIncome(ctx.db, f.anaActor, mine.id))).toBe(
      "income_not_found",
    );
    await deleteIncome(ctx.db, f.actor, mine.id);
    const other = await family();
    expect(await other.list("2026-12")).toEqual([]);
  });

  it("invalid input is rejected", async () => {
    const f = await family();
    for (const bad of [
      { amountMinor: 0 },
      { receiveDay: 0 },
      { receiveDay: 32 },
      { startMonth: "2026-13" },
      { endMonth: "2026-11" },
      { name: " " },
    ])
      await expect(f.make(bad)).rejects.toBeDefined();
  });
});
