import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import { listStatements } from "@/domain/credit/statements";
import {
  deleteExpense,
  listMonth,
  recordExpense,
  refundExpense,
  updateExpense,
} from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import {
  createPaymentMethods,
  listPaymentMethods,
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

async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Família Teste",
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const [renan] = await read((tx) => listPeople(tx));
  if (!renan) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, renan.memberId, {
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
  const actor = { workspaceId, memberId: renan.memberId };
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

describe("estorno de compra (F3-09)", () => {
  it("estornar compra parcelada cancela as parcelas futuras e dá crédito na fatura", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { installments: 3 });
    await f.refund(id);
    const list = await f.statements();
    // Fica só a fatura de dezembro: parcela 1 (+100) e o crédito do estorno (-100).
    expect(list.map((s) => [s.statementMonth, s.totalMinor])).toEqual([
      ["2026-12", 0],
    ]);
    expect(
      list[0]?.items.map((i) => i.amountMinor).sort((a, b) => a - b),
    ).toEqual([-10_000, 10_000]);
  });

  it("estorno depois de cobrado vira crédito na fatura do estorno", async () => {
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

  it("à vista no crédito: crédito integral na fatura do estorno", async () => {
    const f = await family();
    const { id } = await f.buy("Crédito A", { amountMinor: 5_000 });
    await f.refund(id);
    const [s] = await f.statements();
    expect(s?.totalMinor).toBe(0);
  });

  it("o total do mês desconta o estorno, no mês do estorno", async () => {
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

  it("estornar duas vezes é recusado; a mesma chave não duplica", async () => {
    const f = await family();
    const { id } = await f.buy("Pix");
    const key = newId();
    const a = await f.refund(id, { key });
    const b = await f.refund(id, { key });
    expect([a.created, b.created]).toEqual([true, false]);
    expect(await codeOf(f.refund(id))).toBe("already_refunded");
  });

  it("só quem anotou estorna; data antes da compra é recusada", async () => {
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

  it("compra estornada não pode ser editada; excluir leva o estorno junto", async () => {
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
