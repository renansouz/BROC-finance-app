import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { newId } from "@/lib/ids";
import { listStatements } from "@/modules/finance/credit/statements";
import {
  deleteExpense,
  recordExpense,
} from "@/modules/finance/expenses/service";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/modules/finance/payments/service";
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
  const [leo] = await read((tx) => listPeople(tx));
  if (!leo) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, leo.memberId, {
    items: [
      { name: "Pix", kind: "pix", payer: "shared" },
      {
        name: "Crédito A",
        kind: "credit",
        payer: "me",
        closingDay: 10,
        dueDay: 20,
      },
      {
        name: "Crédito B",
        kind: "credit",
        payer: "me",
        closingDay: 25,
        dueDay: 5,
      },
      { name: "Crédito sem dias", kind: "credit", payer: "me" },
    ],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const actor = { workspaceId, memberId: leo.memberId };
  const buy = (card: string, extra: Record<string, unknown> = {}) =>
    recordExpense(ctx.db, actor, {
      amountMinor: 10_000,
      categoryId: cats.find((c) => c.systemKey === "leisure")?.id,
      instrumentId: methods.find((m) => m.name === card)?.instrumentId,
      belongsTo: "shared",
      purchaseDate: "2026-12-05",
      key: newId(),
      ...extra,
    });
  const statements = (from = "2000-01-01") =>
    read((tx) => listStatements(tx, from));
  return { workspaceId, actor, buy, statements };
}

describe("card statements in the DB", () => {
  it("paid in full and installments, on different cards, each on its own statement", async () => {
    const f = await family();
    await f.buy("Crédito A", { amountMinor: 5_000, description: "Mercado" });
    await f.buy("Crédito A", {
      amountMinor: 30_000,
      installments: 3,
      description: "Geladeira",
    });
    await f.buy("Crédito B", {
      amountMinor: 7_000,
      purchaseDate: "2026-12-26",
    });
    const list = await f.statements();
    expect(
      list.map((s) => [s.cardName, s.statementMonth, s.dueDate, s.totalMinor]),
    ).toEqual([
      ["Crédito A", "2026-12", "2026-12-20", 15_000], // 50 do mercado + parcela 1 de 100
      ["Crédito A", "2027-01", "2027-01-20", 10_000],
      ["Crédito B", "2027-01", "2027-02-05", 7_000], // comprou depois do fechamento (25)
      ["Crédito A", "2027-02", "2027-02-20", 10_000],
    ]);
  });

  it("an installment purchase doesn't add its total to the statement, only installments", async () => {
    const f = await family();
    await f.buy("Crédito A", { amountMinor: 120_000, installments: 6 });
    const list = await f.statements();
    expect(list).toHaveLength(6);
    expect(list.reduce((a, s) => a + s.totalMinor, 0)).toBe(120_000);
    expect(list.every((s) => s.totalMinor === 20_000)).toBe(true);
  });

  it("only shows statements due from the requested date", async () => {
    const f = await family();
    await f.buy("Crédito A", { amountMinor: 30_000, installments: 3 });
    const list = await f.statements("2027-01-01");
    expect(list.map((s) => s.dueDate)).toEqual(["2027-01-20", "2027-02-20"]);
  });

  it("a deleted purchase leaves the statement", async () => {
    const f = await family();
    const keep = await f.buy("Crédito A", { amountMinor: 1_000 });
    const gone = await f.buy("Crédito A", {
      amountMinor: 9_000,
      installments: 3,
    });
    await deleteExpense(ctx.db, f.actor, gone.id);
    const list = await f.statements();
    expect(list).toHaveLength(1);
    expect(list[0]?.totalMinor).toBe(1_000);
    expect(keep.created).toBe(true);
  });

  it("Pix and cards without closing and due days are left out", async () => {
    const f = await family();
    await f.buy("Pix");
    await f.buy("Crédito sem dias");
    expect(await f.statements()).toEqual([]);
  });

  it("another household can't see the statements", async () => {
    const a = await family();
    const b = await family();
    await a.buy("Crédito A");
    expect(await b.statements()).toEqual([]);
    expect(await a.statements()).toHaveLength(1);
  });

  it("statement purchases come with description, amount, date and installment", async () => {
    const f = await family();
    await f.buy("Crédito A", {
      amountMinor: 30_000,
      installments: 3,
      description: "Geladeira",
    });
    const [first] = await f.statements();
    expect(first?.items).toEqual([
      {
        description: "Geladeira",
        amountMinor: 10_000,
        purchaseDate: "2026-12-05",
        number: 1,
        count: 3,
      },
    ]);
  });
});
