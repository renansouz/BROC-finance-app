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
  listMonth,
  recordExpense,
  refundExpense,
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
        name: "Crédito A",
        kind: "credit",
        payer: "me",
        closingDay: 10,
        dueDay: 20,
      },
    ],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const actor = { workspaceId, memberId: leo.memberId };
  const buy = (card: string, extra: Record<string, unknown> = {}) =>
    recordExpense(ctx.db, actor, {
      amountMinor: 30_000,
      categoryId: cats.find((c) => c.systemKey === "leisure")?.id,
      instrumentId: methods.find((m) => m.name === card)?.instrumentId,
      belongsTo: "shared",
      purchaseDate: "2026-12-05",
      key: newId(),
      ...extra,
    });
  const refund = (id: string, extra: Record<string, unknown> = {}) =>
    refundExpense(ctx.db, actor, {
      id,
      refundDate: "2026-12-06",
      key: newId(),
      ...extra,
    });
  const statements = () => read((tx) => listStatements(tx, "2000-01-01"));
  const month = (m: string) => read((tx) => listMonth(tx, m));
  return { workspaceId, actor, buy, refund, statements, month, read };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("purchase refund", () => {
  it("refunding an installment purchase cancels future installments and credits the statement", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { installments: 3 });
    await f.refund(id);
    const list = await f.statements();
    expect(list.map((s) => [s.statementMonth, s.totalMinor])).toEqual([
      ["2026-12", 0],
    ]);
    expect(
      list[0]?.items.map((i) => i.amountMinor).sort((a, b) => a - b),
    ).toEqual([-10_000, 10_000]);
  });

  it("a refund after billing becomes a credit on the refund's statement", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { installments: 3 });
    await f.refund(id, { refundDate: "2027-01-15" });
    const list = await f.statements();
    expect(list.map((s) => [s.statementMonth, s.totalMinor])).toEqual([
      ["2026-12", 10_000],
      ["2027-01", 10_000],
      ["2027-02", -20_000], // parcelas 1 e 2 já cobradas voltam como crédito
    ]);
  });

  it("paid in full on credit: full credit on the refund's statement", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { amountMinor: 5_000 });
    await f.refund(id);
    const [s] = await f.statements();
    expect(s?.totalMinor).toBe(0);
  });

  it("the month total subtracts the refund, in the refund month", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { amountMinor: 8_000 });
    await f.buy("Pix", { amountMinor: 2_000 });
    expect((await f.month("2026-12")).totalMinor).toBe(10_000);
    await f.refund(id, { refundDate: "2027-01-03" });
    expect((await f.month("2026-12")).totalMinor).toBe(10_000);
    const jan = await f.month("2027-01");
    expect(jan.totalMinor).toBe(-8_000);
    expect(jan.items[0]).toMatchObject({ kind: "refund", amountMinor: 8_000 });
  });

  it("refunding twice is rejected; the same key doesn't duplicate", async () => {
    const f = await family();
    const { id } = await f.buy("Pix");
    const key = newId();
    const a = await f.refund(id, { key });
    const b = await f.refund(id, { key });
    expect([a.created, b.created]).toEqual([true, false]);
    expect(await codeOf(f.refund(id))).toBe("already_refunded");
  });

  it("only the recorder can refund; a date before the purchase is rejected", async () => {
    const f = await family();
    const { id } = await f.buy("Pix");
    expect(await codeOf(f.refund(id, { refundDate: "2026-12-04" }))).toBe(
      "refund_before_purchase",
    );
    expect(await codeOf(f.refund(newId()))).toBe("expense_not_found");
    const other = await family();
    expect(
      await codeOf(
        refundExpense(ctx.db, other.actor, {
          id,
          refundDate: "2026-12-06",
          key: newId(),
        }),
      ),
    ).toBe("expense_not_found");
  });

  it("a refunded purchase can't be edited; deleting takes the refund with it", async () => {
    const f = await family();
    const { id } = await f.buy("Pix", { amountMinor: 4_000 });
    await f.refund(id);
    expect(
      await codeOf(
        updateExpense(ctx.db, f.actor, id, {
          amountMinor: 1,
          categoryId: newId(),
          instrumentId: newId(),
          belongsTo: "shared",
          purchaseDate: "2026-12-05",
          installments: 1,
        }),
      ),
    ).toBe("expense_refunded");
    await deleteExpense(ctx.db, f.actor, id);
    expect((await f.month("2026-12")).totalMinor).toBe(0);
  });
});
