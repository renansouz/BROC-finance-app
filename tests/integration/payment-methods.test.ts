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
import { listMonth, recordExpense } from "@/modules/finance/expenses/service";
import {
  createPaymentMethods,
  deletePaymentMethod,
  listMyPaymentMethods,
  PaymentError,
  renamePaymentMethod,
} from "@/modules/finance/payments/service";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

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
    items: [
      { name: "Pix Leo", kind: "pix", payer: "me" },
      {
        name: "Crédito Leo",
        kind: "credit",
        payer: "me",
        closingDay: 5,
        dueDay: 12,
      },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, ana, {
    items: [{ name: "Pix Ana", kind: "pix", payer: "me" }],
  });
  const mine = await read((tx) => listMyPaymentMethods(tx, leo));
  const hers = await read((tx) => listMyPaymentMethods(tx, ana));
  const cats = await read((tx) => listCategories(tx));
  return {
    workspaceId,
    actor: { workspaceId, memberId: leo },
    anaActor: { workspaceId, memberId: ana },
    mine: (name: string) =>
      mine.find((m) => m.name === name)?.instrumentId as string,
    hers: hers[0]?.instrumentId as string,
    myNames: async () =>
      (await read((tx) => listMyPaymentMethods(tx, leo))).map((m) => m.name),
    cat: cats[0]?.id as string,
  };
}

describe("payment methods: rename and delete", () => {
  it("renames the person's own method (instrument and account)", async () => {
    const f = await family();
    await renamePaymentMethod(ctx.db, f.actor, f.mine("Pix Leo"), "Pix Nubank");
    expect(await f.myNames()).toContain("Pix Nubank");
    expect(await f.myNames()).not.toContain("Pix Leo");
  });

  it("can't touch someone else's method or repeat a name", async () => {
    const f = await family();
    expect(
      await codeOf(renamePaymentMethod(ctx.db, f.actor, f.hers, "X")),
    ).toBe("method_not_found");
    expect(await codeOf(deletePaymentMethod(ctx.db, f.actor, f.hers))).toBe(
      "method_not_found",
    );
    expect(
      await codeOf(
        renamePaymentMethod(
          ctx.db,
          f.actor,
          f.mine("Pix Leo"),
          " crédito leo ",
        ),
      ),
    ).toBe("name_taken");
    expect(
      await codeOf(
        renamePaymentMethod(ctx.db, f.actor, f.mine("Pix Leo"), "  "),
      ),
    ).toBe("erro");
  });

  it("deleting hides it from pickers and keeps old expenses", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      key: newId(),
      amountMinor: 1000,
      categoryId: f.cat,
      instrumentId: f.mine("Pix Leo"),
      belongsTo: "me",
      purchaseDate: "2026-12-02",
      installments: 1,
    });
    await deletePaymentMethod(ctx.db, f.actor, f.mine("Pix Leo"));
    expect(await f.myNames()).toEqual(["Crédito Leo"]);
    const items = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      listMonth(tx, "2026-12"),
    );
    expect(items.items).toHaveLength(1);
  });

  it("never leaves the person without a method and frees the bill that used it", async () => {
    const f = await family();
    await createBill(
      ctx.db,
      f.actor,
      {
        name: "Aluguel",
        amountMinor: 100_000,
        categoryId: f.cat,
        belongsTo: "me",
        instrumentId: f.mine("Pix Leo"),
        dueDay: 10,
        startMonth: "2026-12",
      },
      "2026-12-04",
    );
    await deletePaymentMethod(ctx.db, f.actor, f.mine("Pix Leo"));
    expect(
      await codeOf(deletePaymentMethod(ctx.db, f.actor, f.mine("Crédito Leo"))),
    ).toBe("last_method");
    expect(PaymentError).toBeDefined();
  });
});
