import { sql } from "drizzle-orm";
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
  deleteExpense,
  ExpenseError,
  getExpense,
  listInstallments,
  listMonth,
  recordExpense,
  updateExpense,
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
        name: "Crédito Leo",
        kind: "credit",
        payer: "me",
        closingDay: 10,
        dueDay: 20,
      },
      { name: "Crédito sem dias", kind: "credit", payer: "me" },
    ],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const method = (n: string) =>
    methods.find((m) => m.name === n)?.instrumentId ?? "";
  const actor = { workspaceId, memberId: leo.memberId };
  const buy = (extra: Record<string, unknown> = {}) =>
    recordExpense(ctx.db, actor, {
      amountMinor: 120_000,
      categoryId: cats.find((c) => c.systemKey === "leisure")?.id,
      instrumentId: method("Crédito Leo"),
      belongsTo: "shared",
      purchaseDate: "2026-12-05",
      key: newId(),
      ...extra,
    });
  return { workspaceId, actor, read, method, cats, buy };
}

describe("credit card with closing and due days", () => {
  it("only credit accepts the days, and both together", async () => {
    const f = await family();
    const make = (item: Record<string, unknown>) =>
      createPaymentMethods(ctx.db, f.workspaceId, f.actor.memberId, {
        items: [{ name: "X", payer: "me", ...item }],
      });
    await expect(
      make({ kind: "pix", closingDay: 10, dueDay: 20 }),
    ).rejects.toThrow();
    await expect(make({ kind: "credit", closingDay: 10 })).rejects.toThrow();
    await expect(
      make({ kind: "credit", closingDay: 0, dueDay: 20 }),
    ).rejects.toThrow();
    await expect(
      make({ kind: "credit", closingDay: 10, dueDay: 32 }),
    ).rejects.toThrow();
  });
});

describe("installment purchase (FR-11)", () => {
  it("R$ 1.200 in 6x: R$ 1.200 of spending in the purchase month and six commitments", async () => {
    const f = await family();
    await f.buy({ installments: 6 });
    const dec = await f.read((tx) => listMonth(tx, "2026-12"));
    expect(dec.totalMinor).toBe(120_000);
    expect(dec.items).toHaveLength(1);
    for (const month of ["2027-01", "2027-02", "2027-05"]) {
      expect((await f.read((tx) => listMonth(tx, month))).totalMinor).toBe(0);
    }
    const parts = await f.read((tx) => listInstallments(tx, "2026-01-01"));
    expect(parts).toHaveLength(6);
    expect(parts.map((p) => p.amountMinor)).toEqual(Array(6).fill(20_000));
    expect(parts.map((p) => [p.number, p.count])).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => [n, 6]),
    );
    expect(parts.map((p) => p.statementMonth)).toEqual([
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
    ]);
    expect(parts[0]?.dueDate).toBe("2026-12-20");
    expect(parts[5]?.dueDate).toBe("2027-05-20");
    expect(parts.every((p) => p.settledDate === null)).toBe(true);
  });

  it("cents: R$ 100,00 in 3x = 33,34 + 33,33 + 33,33, and the sum adds up", async () => {
    const f = await family();
    await f.buy({ amountMinor: 10_000, installments: 3 });
    const parts = await f.read((tx) => listInstallments(tx, "2026-01-01"));
    expect(parts.map((p) => p.amountMinor)).toEqual([3334, 3333, 3333]);
  });

  it("a purchase after closing starts on the next statement", async () => {
    const f = await family();
    await f.buy({ installments: 2, purchaseDate: "2026-12-11" });
    const parts = await f.read((tx) => listInstallments(tx, "2026-01-01"));
    expect(parts.map((p) => p.statementMonth)).toEqual(["2027-01", "2027-02"]);
    expect((await f.read((tx) => listMonth(tx, "2026-12"))).totalMinor).toBe(
      120_000,
    );
  });

  it("paid in full (1x or missing) creates no installments", async () => {
    const f = await family();
    await f.buy();
    await f.buy({ installments: 1 });
    expect(await f.read((tx) => listInstallments(tx, "2000-01-01"))).toEqual(
      [],
    );
  });

  it("double click (same key) saves one purchase and six installments, not twelve", async () => {
    const f = await family();
    const key = newId();
    const [a, b] = await Promise.all([
      f.buy({ installments: 6, key }),
      f.buy({ installments: 6, key }),
    ]);
    expect(a.id).toBe(b.id);
    expect(
      await f.read((tx) => listInstallments(tx, "2000-01-01")),
    ).toHaveLength(6);
  });

  it("credit only: Pix in installments is rejected and nothing is saved", async () => {
    const f = await family();
    await expect(
      f.buy({ installments: 3, instrumentId: f.method("Pix") }),
    ).rejects.toMatchObject({ code: "installments_need_credit" });
    expect((await f.read((tx) => listMonth(tx, "2026-12"))).items).toEqual([]);
  });

  it("credit without closing and due days can't split, and nothing is saved", async () => {
    const f = await family();
    await expect(
      f.buy({ installments: 3, instrumentId: f.method("Crédito sem dias") }),
    ).rejects.toMatchObject({ code: "card_profile_missing" });
    expect((await f.read((tx) => listMonth(tx, "2026-12"))).items).toEqual([]);
    await f.buy({ instrumentId: f.method("Crédito sem dias") });
  });

  it.each([0, -1, 2.5, 61, "3"])("rejects %s installments", async (n) => {
    const f = await family();
    await expect(f.buy({ installments: n })).rejects.toThrow();
  });

  it("rejects an amount smaller than the installment count", async () => {
    const f = await family();
    await expect(f.buy({ amountMinor: 2, installments: 3 })).rejects.toThrow(
      RangeError,
    );
  });
});

describe("edit and delete an installment purchase", () => {
  it("the edit form gets the installment count", async () => {
    const f = await family();
    const { id } = await f.buy({ installments: 6 });
    const got = await f.read((tx) => getExpense(tx, f.actor.memberId, id));
    expect(got?.installments).toBe(6);
    const { id: cash } = await f.buy();
    expect(
      (await f.read((tx) => getExpense(tx, f.actor.memberId, cash)))
        ?.installments,
    ).toBe(1);
  });

  it("changing the amount rebuilds the installments; old ones no longer show", async () => {
    const f = await family();
    const { id } = await f.buy({ installments: 6 });
    await updateExpense(ctx.db, f.actor, id, {
      amountMinor: 90_000,
      categoryId: f.cats.find((c) => c.systemKey === "leisure")?.id,
      instrumentId: f.method("Crédito Leo"),
      belongsTo: "shared",
      purchaseDate: "2026-12-05",
      installments: 6,
    });
    const parts = await f.read((tx) => listInstallments(tx, "2000-01-01"));
    expect(parts).toHaveLength(6);
    expect(parts.map((p) => p.amountMinor)).toEqual(Array(6).fill(15_000));
    expect((await f.read((tx) => listMonth(tx, "2026-12"))).totalMinor).toBe(
      90_000,
    );
  });

  it("switching to paid in full removes installments; switching to installments creates them", async () => {
    const f = await family();
    const { id } = await f.buy({ installments: 6 });
    const edit = (installments: number) =>
      updateExpense(ctx.db, f.actor, id, {
        amountMinor: 120_000,
        categoryId: f.cats.find((c) => c.systemKey === "leisure")?.id,
        instrumentId: f.method("Crédito Leo"),
        belongsTo: "shared",
        purchaseDate: "2026-12-05",
        installments,
      });
    await edit(1);
    expect(
      await f.read((tx) => listInstallments(tx, "2000-01-01")),
    ).toHaveLength(0);
    await edit(3);
    expect(
      await f.read((tx) => listInstallments(tx, "2000-01-01")),
    ).toHaveLength(3);
  });

  it("an installment purchase can't become Pix", async () => {
    const f = await family();
    const { id } = await f.buy({ installments: 6 });
    await expect(
      updateExpense(ctx.db, f.actor, id, {
        amountMinor: 120_000,
        categoryId: f.cats.find((c) => c.systemKey === "leisure")?.id,
        instrumentId: f.method("Pix"),
        belongsTo: "shared",
        purchaseDate: "2026-12-05",
        installments: 6,
      }),
    ).rejects.toBeInstanceOf(ExpenseError);
  });

  it("deleting the purchase removes the commitments too", async () => {
    const f = await family();
    const { id } = await f.buy({ installments: 6 });
    await deleteExpense(ctx.db, f.actor, id);
    expect(
      await f.read((tx) => listInstallments(tx, "2000-01-01")),
    ).toHaveLength(0);
    const { rows } = await ctx.pool.query(
      "select count(*)::int as n from installments where workspace_id = $1 and deleted_at is not null",
      [f.workspaceId],
    );
    expect(rows[0].n).toBe(6);
  });
});

describe("commitments: filter and isolation", () => {
  it("lists only from the requested month on, by due date", async () => {
    const f = await family();
    await f.buy({ installments: 6 });
    const from = await f.read((tx) => listInstallments(tx, "2027-03-01"));
    expect(from.map((p) => p.number)).toEqual([4, 5, 6]);
  });

  it("another household can't see the installments or link one to another household's purchase", async () => {
    const a = await family();
    const b = await family();
    const { id } = await a.buy({ installments: 2 });
    expect(
      await b.read((tx) => listInstallments(tx, "2000-01-01")),
    ).toHaveLength(0);
    await expect(
      b.read((tx) =>
        tx.execute(sql`
          insert into installments (id, workspace_id, purchase_id, number, count, amount_minor, statement_month, due_date)
          values (${newId()}, ${b.workspaceId}, ${id}, 1, 1, 100, '2026-12-01', '2026-12-20')`),
      ),
    ).rejects.toThrow();
  });
});
