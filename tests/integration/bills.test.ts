import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  createBill,
  deleteBill,
  ensureBills,
  listBills,
  payBill,
  setBillSkipped,
  updateBill,
} from "@/domain/bills/service";
import { listMonth } from "@/domain/expenses/service";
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

const TODAY = "2026-12-04";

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
  const people = await read((tx) => listPeople(tx));
  const renan = people.find((p) => p.displayName === "Renan");
  const nicole = people.find((p) => p.displayName === "Nicole");
  if (!renan || !nicole) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, renan.memberId, {
    items: [{ name: "Pix Renan", kind: "pix", payer: "shared" }],
  });
  await createPaymentMethods(ctx.db, workspaceId, nicole.memberId, {
    items: [{ name: "Pix Nicole", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const housing = cats.find((c) => c.systemKey === "housing")?.id as string;
  const actor = { workspaceId, memberId: renan.memberId };
  const nicoleActor = { workspaceId, memberId: nicole.memberId };
  const pixRenan = methods.find((m) => m.name === "Pix Renan")
    ?.instrumentId as string;
  const pixNicole = methods.find((m) => m.name === "Pix Nicole")
    ?.instrumentId as string;
  const base = {
    name: "Aluguel",
    amountMinor: 150_000,
    categoryId: housing,
    belongsTo: "shared",
    dueDay: 10,
    startMonth: "2026-12",
  };
  const make = (extra: Record<string, unknown> = {}) =>
    createBill(ctx.db, actor, { ...base, ...extra }, TODAY);
  const bills = (month: string) => read((tx) => listBills(tx, month));
  const month = (m: string) => read((tx) => listMonth(tx, m));
  const pay = (id: string, extra: Record<string, unknown> = {}, who = actor) =>
    payBill(ctx.db, who, {
      billId: id,
      instrumentId: pixRenan,
      paidDate: "2026-12-04",
      amountMinor: 150_000,
      key: newId(),
      ...extra,
    });
  return {
    workspaceId,
    actor,
    nicoleActor,
    pixRenan,
    pixNicole,
    nicoleId: nicole.memberId,
    make,
    bills,
    month,
    pay,
    read,
  };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("contas fixas (E5)", () => {
  it("criar gera o mês atual e o próximo, e gerar de novo não duplica", async () => {
    const f = await family();
    await f.make();
    expect((await f.bills("2026-12")).map((b) => b.dueDate)).toEqual([
      "2026-12-10",
    ]);
    expect((await f.bills("2027-01")).map((b) => b.dueDate)).toEqual([
      "2027-01-10",
    ]);
    expect(await f.bills("2027-02")).toEqual([]);
    await ensureBills(ctx.db, f.workspaceId, TODAY);
    await ensureBills(ctx.db, f.workspaceId, TODAY);
    expect(await f.bills("2026-12")).toHaveLength(1);
    // Um mês depois, o mês novo aparece.
    await ensureBills(ctx.db, f.workspaceId, "2027-01-02");
    expect(await f.bills("2027-02")).toHaveLength(1);
  });

  it("não volta no tempo: conta que começou no passado gera só a partir de hoje", async () => {
    const f = await family();
    await f.make({ startMonth: "2026-01" });
    expect(await f.bills("2026-11")).toEqual([]);
    expect(await f.bills("2026-12")).toHaveLength(1);
  });

  it("respeita início e fim", async () => {
    const f = await family();
    await f.make({ startMonth: "2027-01", endMonth: "2027-01", name: "Curso" });
    expect(await f.bills("2026-12")).toEqual([]);
    expect(await f.bills("2027-01")).toHaveLength(1);
    await ensureBills(ctx.db, f.workspaceId, "2027-02-01");
    expect(await f.bills("2027-02")).toEqual([]);
  });

  it("previsto não é gasto: só vira gasto quando a pessoa paga", async () => {
    const f = await family();
    await f.make();
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    const [bill] = await f.bills("2026-12");
    await f.pay(bill?.id as string, { amountMinor: 152_300 });
    const m = await f.month("2026-12");
    expect(m.totalMinor).toBe(152_300); // valor real, não o previsto
    expect(m.items[0]).toMatchObject({ description: "Aluguel" });
    const [after] = await f.bills("2026-12");
    expect(after).toMatchObject({ status: "paid", amountMinor: 152_300 });
  });

  it("pagar duas vezes com a mesma chave grava uma vez; outra chave é recusada", async () => {
    const f = await family();
    await f.make();
    const [bill] = await f.bills("2026-12");
    const key = newId();
    const a = await f.pay(bill?.id as string, { key });
    const b = await f.pay(bill?.id as string, { key });
    expect([a.created, b.created]).toEqual([true, false]);
    expect((await f.month("2026-12")).items).toHaveLength(1);
    expect(await codeOf(f.pay(bill?.id as string))).toBe("bill_not_planned");
  });

  it("pular tira do previsto, não vira gasto e pode ser desfeito", async () => {
    const f = await family();
    await f.make();
    const [bill] = await f.bills("2026-12");
    await setBillSkipped(ctx.db, f.actor, bill?.id as string, true);
    expect((await f.bills("2026-12"))[0]?.status).toBe("skipped");
    expect(await codeOf(f.pay(bill?.id as string))).toBe("bill_not_planned");
    await setBillSkipped(ctx.db, f.actor, bill?.id as string, false);
    expect((await f.bills("2026-12"))[0]?.status).toBe("planned");
    await f.pay(bill?.id as string);
    expect(
      await codeOf(setBillSkipped(ctx.db, f.actor, bill?.id as string, true)),
    ).toBe("bill_not_planned");
  });

  it("qualquer pessoa da casa paga, com o próprio meio; meio de outro é recusado", async () => {
    const f = await family();
    await f.make();
    const [bill] = await f.bills("2026-12");
    expect(
      await codeOf(
        f.pay(bill?.id as string, { instrumentId: f.pixRenan }, f.nicoleActor),
      ),
    ).toBe("instrument_not_yours");
    await f.pay(
      bill?.id as string,
      { instrumentId: f.pixNicole },
      f.nicoleActor,
    );
    expect((await f.month("2026-12")).items).toHaveLength(1);
  });

  it("só quem criou altera a regra; o previsto muda, o já pago não", async () => {
    const f = await family();
    const rule = await f.make();
    const [dec] = await f.bills("2026-12");
    await f.pay(dec?.id as string);
    const cat = (await f.bills("2026-12"))[0]?.categoryId;
    const change = {
      name: "Aluguel",
      amountMinor: 160_000,
      categoryId: cat,
      belongsTo: "shared",
      dueDay: 15,
      startMonth: "2026-12",
    };
    expect(
      await codeOf(updateBill(ctx.db, f.nicoleActor, rule.id, change, TODAY)),
    ).toBe("bill_not_found");
    await updateBill(ctx.db, f.actor, rule.id, change, TODAY);
    const [d2] = await f.bills("2026-12");
    const [j2] = await f.bills("2027-01");
    expect(d2).toMatchObject({ status: "paid", amountMinor: 150_000 });
    expect(j2).toMatchObject({
      status: "planned",
      amountMinor: 160_000,
      dueDate: "2027-01-15",
    });
  });

  it("encurtar o fim apaga o previsto que sobrou, não o pago", async () => {
    const f = await family();
    const rule = await f.make();
    const cat = (await f.bills("2026-12"))[0]?.categoryId;
    await updateBill(
      ctx.db,
      f.actor,
      rule.id,
      {
        name: "Aluguel",
        amountMinor: 150_000,
        categoryId: cat,
        belongsTo: "shared",
        dueDay: 10,
        startMonth: "2026-12",
        endMonth: "2026-12",
      },
      TODAY,
    );
    expect(await f.bills("2027-01")).toEqual([]);
    expect(await f.bills("2026-12")).toHaveLength(1);
  });

  it("excluir a conta some do previsto, mantém o que já foi pago e não volta a gerar", async () => {
    const f = await family();
    const rule = await f.make();
    const [dec] = await f.bills("2026-12");
    await f.pay(dec?.id as string);
    expect(await codeOf(deleteBill(ctx.db, f.nicoleActor, rule.id))).toBe(
      "bill_not_found",
    );
    await deleteBill(ctx.db, f.actor, rule.id);
    expect(await f.bills("2027-01")).toEqual([]);
    await ensureBills(ctx.db, f.workspaceId, "2027-01-02");
    expect(await f.bills("2027-02")).toEqual([]);
    expect((await f.month("2026-12")).items).toHaveLength(1);
  });

  it("outra casa não vê nem paga", async () => {
    const a = await family();
    const b = await family();
    await a.make();
    const [bill] = await a.bills("2026-12");
    expect(await b.bills("2026-12")).toEqual([]);
    expect(await codeOf(b.pay(bill?.id as string))).toBe("bill_not_found");
  });

  it("entrada inválida é recusada", async () => {
    const f = await family();
    for (const bad of [
      { amountMinor: 0 },
      { dueDay: 0 },
      { dueDay: 32 },
      { startMonth: "2026-13" },
      { endMonth: "2026-11" },
      { name: "  " },
      { categoryId: "x" },
    ]) {
      await expect(f.make(bad)).rejects.toBeDefined();
    }
  });
});
