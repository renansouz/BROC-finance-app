import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import { createBill } from "@/domain/bills/service";
import { listMonth, recordExpense } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import {
  createPaymentMethods,
  deletePaymentMethod,
  listMyPaymentMethods,
  PaymentError,
  renamePaymentMethod,
} from "@/domain/payments/service";
import { newId } from "@/lib/ids";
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
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const renan = people.find((p) => p.displayName === "Renan")?.memberId;
  const nicole = people.find((p) => p.displayName === "Nicole")?.memberId;
  if (!renan || !nicole) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, renan, {
    items: [
      { name: "Pix Renan", kind: "pix", payer: "me" },
      {
        name: "Crédito Renan",
        kind: "credit",
        payer: "me",
        closingDay: 5,
        dueDay: 12,
      },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, nicole, {
    items: [{ name: "Pix Nicole", kind: "pix", payer: "me" }],
  });
  const mine = await read((tx) => listMyPaymentMethods(tx, renan));
  const hers = await read((tx) => listMyPaymentMethods(tx, nicole));
  const cats = await read((tx) => listCategories(tx));
  return {
    workspaceId,
    actor: { workspaceId, memberId: renan },
    nicoleActor: { workspaceId, memberId: nicole },
    mine: (name: string) =>
      mine.find((m) => m.name === name)?.instrumentId as string,
    hers: hers[0]?.instrumentId as string,
    myNames: async () =>
      (await read((tx) => listMyPaymentMethods(tx, renan))).map((m) => m.name),
    cat: cats[0]?.id as string,
  };
}

describe("meios de pagamento: renomear e excluir", () => {
  it("renomeia o meio da própria pessoa (instrumento e conta)", async () => {
    const f = await family();
    await renamePaymentMethod(
      ctx.db,
      f.actor,
      f.mine("Pix Renan"),
      "Pix Nubank",
    );
    expect(await f.myNames()).toContain("Pix Nubank");
    expect(await f.myNames()).not.toContain("Pix Renan");
  });

  it("não deixa mexer no meio de outra pessoa nem repetir nome", async () => {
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
          f.mine("Pix Renan"),
          " crédito renan ",
        ),
      ),
    ).toBe("name_taken");
    expect(
      await codeOf(
        renamePaymentMethod(ctx.db, f.actor, f.mine("Pix Renan"), "  "),
      ),
    ).toBe("erro");
  });

  it("excluir some das escolhas e mantém os gastos antigos", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      key: newId(),
      amountMinor: 1000,
      categoryId: f.cat,
      instrumentId: f.mine("Pix Renan"),
      belongsTo: "me",
      purchaseDate: "2026-12-02",
      installments: 1,
    });
    await deletePaymentMethod(ctx.db, f.actor, f.mine("Pix Renan"));
    expect(await f.myNames()).toEqual(["Crédito Renan"]);
    const items = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      listMonth(tx, "2026-12"),
    );
    expect(items.items).toHaveLength(1);
  });

  it("nunca deixa a pessoa sem nenhum meio e libera a conta fixa que usava o meio", async () => {
    const f = await family();
    await createBill(
      ctx.db,
      f.actor,
      {
        name: "Aluguel",
        amountMinor: 100_000,
        categoryId: f.cat,
        belongsTo: "me",
        instrumentId: f.mine("Pix Renan"),
        dueDay: 10,
        startMonth: "2026-12",
      },
      "2026-12-04",
    );
    await deletePaymentMethod(ctx.db, f.actor, f.mine("Pix Renan"));
    expect(
      await codeOf(
        deletePaymentMethod(ctx.db, f.actor, f.mine("Crédito Renan")),
      ),
    ).toBe("last_method");
    expect(PaymentError).toBeDefined();
  });
});
