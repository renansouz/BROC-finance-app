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
  deleteBill,
  ensureBills,
  listBills,
  payBill,
  setBillSkipped,
  updateBill,
} from "@/modules/finance/bills/service";
import {
  deleteExpense,
  listMonth,
  updateExpense,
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

const TODAY = "2026-12-04";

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
    items: [{ name: "Pix Leo", kind: "pix", payer: "shared" }],
  });
  await createPaymentMethods(ctx.db, workspaceId, ana.memberId, {
    items: [{ name: "Pix Ana", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const housing = cats.find((c) => c.systemKey === "housing")?.id as string;
  const actor = { workspaceId, memberId: leo.memberId };
  const anaActor = { workspaceId, memberId: ana.memberId };
  const pixLeo = methods.find((m) => m.name === "Pix Leo")
    ?.instrumentId as string;
  const pixAna = methods.find((m) => m.name === "Pix Ana")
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
      instrumentId: pixLeo,
      paidDate: "2026-12-04",
      amountMinor: 150_000,
      key: newId(),
      ...extra,
    });
  return {
    workspaceId,
    actor,
    anaActor,
    pixLeo,
    pixAna,
    anaId: ana.memberId,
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

describe("bills", () => {
  it("creating generates this month and next, and generating again doesn't duplicate", async () => {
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
    await ensureBills(ctx.db, f.workspaceId, "2027-01-02");
    expect(await f.bills("2027-02")).toHaveLength(1);
  });

  it("doesn't go back in time: a bill that started in the past only generates from today", async () => {
    const f = await family();
    await f.make({ startMonth: "2026-01" });
    expect(await f.bills("2026-11")).toEqual([]);
    expect(await f.bills("2026-12")).toHaveLength(1);
  });

  it("respects start and end", async () => {
    const f = await family();
    await f.make({ startMonth: "2027-01", endMonth: "2027-01", name: "Curso" });
    expect(await f.bills("2026-12")).toEqual([]);
    expect(await f.bills("2027-01")).toHaveLength(1);
    await ensureBills(ctx.db, f.workspaceId, "2027-02-01");
    expect(await f.bills("2027-02")).toEqual([]);
  });

  it("expected isn't spending: it only becomes an expense when paid", async () => {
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

  it("paying twice with the same key saves once; another key is rejected", async () => {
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

  it("skipping removes it from expected, isn't spending and can be undone", async () => {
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

  it("anyone in the household pays with their own method; someone else's is rejected", async () => {
    const f = await family();
    await f.make();
    const [bill] = await f.bills("2026-12");
    expect(
      await codeOf(
        f.pay(bill?.id as string, { instrumentId: f.pixLeo }, f.anaActor),
      ),
    ).toBe("instrument_not_yours");
    await f.pay(bill?.id as string, { instrumentId: f.pixAna }, f.anaActor);
    expect((await f.month("2026-12")).items).toHaveLength(1);
  });

  it("expected follows rule changes, paid doesn't; a personal bill is only editable by its owner", async () => {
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
    const mine = await f.make({ name: "Academia", belongsTo: "me" });
    expect(
      await codeOf(updateBill(ctx.db, f.anaActor, mine.id, change, TODAY)),
    ).toBe("bill_not_found");
    await updateBill(ctx.db, f.actor, rule.id, change, TODAY);
    const byName = async (m: string) =>
      (await f.bills(m)).find((b) => b.name === "Aluguel");
    const d2 = await byName("2026-12");
    const j2 = await byName("2027-01");
    expect(d2).toMatchObject({ status: "paid", amountMinor: 150_000 });
    expect(j2).toMatchObject({
      status: "planned",
      amountMinor: 160_000,
      dueDate: "2027-01-15",
    });
  });

  it("moving the end earlier drops leftover expected rows, not paid ones", async () => {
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

  it("deleting the bill drops it from expected, keeps what was paid and stops generating", async () => {
    const f = await family();
    const rule = await f.make();
    const [dec] = await f.bills("2026-12");
    await f.pay(dec?.id as string);
    const mine = await f.make({ name: "Academia", belongsTo: "me" });
    expect(await codeOf(deleteBill(ctx.db, f.anaActor, mine.id))).toBe(
      "bill_not_found",
    );
    await deleteBill(ctx.db, f.actor, rule.id);
    await deleteBill(ctx.db, f.actor, mine.id);
    expect(await f.bills("2027-01")).toEqual([]);
    await ensureBills(ctx.db, f.workspaceId, "2027-01-02");
    expect(await f.bills("2027-02")).toEqual([]);
    expect((await f.month("2026-12")).items).toHaveLength(1);
  });

  it("another household can't see or pay it", async () => {
    const a = await family();
    const b = await family();
    await a.make();
    const [bill] = await a.bills("2026-12");
    expect(await b.bills("2026-12")).toEqual([]);
    expect(await codeOf(b.pay(bill?.id as string))).toBe("bill_not_found");
  });

  it("invalid input is rejected", async () => {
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

describe("bills: review fixes", () => {
  it("deleting a paid bill's expense puts the bill back to planned with the expected amount", async () => {
    const f = await family();
    await f.make();
    const [bill] = await f.bills("2026-12");
    const paid = await f.pay(bill?.id as string, { amountMinor: 152_300 });
    expect((await f.bills("2026-12"))[0]?.status).toBe("paid");
    await deleteExpense(ctx.db, f.actor, paid.id);
    const [after] = await f.bills("2026-12");
    expect(after).toMatchObject({ status: "planned", amountMinor: 150_000 });
    await f.pay(bill?.id as string); // dá para pagar de novo
    expect((await f.month("2026-12")).items).toHaveLength(1);
  });

  it("editing a paid bill's expense amount updates the bill and keeps the due month", async () => {
    const f = await family();
    await f.make();
    const [jan] = await f.bills("2027-01");
    const paid = await f.pay(jan?.id as string);
    const cat = jan?.categoryId as string;
    await updateExpense(ctx.db, f.actor, paid.id, {
      amountMinor: 155_000,
      categoryId: cat,
      instrumentId: f.pixLeo,
      belongsTo: "shared",
      purchaseDate: "2026-12-06",
      description: "Aluguel",
      installments: 1,
    });
    expect((await f.bills("2027-01"))[0]?.amountMinor).toBe(155_000);
    expect((await f.month("2027-01")).items).toHaveLength(1);
    expect((await f.month("2026-12")).items).toHaveLength(0);
  });

  it("a bill paid before the due date counts in the due month", async () => {
    const f = await family();
    await f.make();
    const [jan] = await f.bills("2027-01");
    await f.pay(jan?.id as string, { paidDate: "2026-12-04" });
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    expect((await f.month("2027-01")).totalMinor).toBe(150_000);
  });

  it("generates expected rows up to the requested month (for future Summaries)", async () => {
    const f = await family();
    await f.make();
    expect(await f.bills("2027-03")).toEqual([]);
    await ensureBills(ctx.db, f.workspaceId, TODAY, "2027-03");
    expect(await f.bills("2027-02")).toHaveLength(1);
    expect(await f.bills("2027-03")).toHaveLength(1);
  });

  it("variable amount: paying updates the next months; fixed amount doesn't change", async () => {
    const f = await family();
    await f.make({ name: "Luz", amountKind: "variable", amountMinor: 15_000 });
    await f.make({ name: "Internet", amountMinor: 10_000 });
    const dec = await f.bills("2026-12");
    const luz = dec.find((b) => b.name === "Luz");
    const net = dec.find((b) => b.name === "Internet");
    await f.pay(luz?.id as string, { amountMinor: 18_000 });
    await f.pay(net?.id as string, { amountMinor: 10_500 });
    const jan = await f.bills("2027-01");
    expect(jan.find((b) => b.name === "Luz")).toMatchObject({
      amountMinor: 18_000,
      amountKind: "variable",
    });
    expect(jan.find((b) => b.name === "Internet")).toMatchObject({
      amountMinor: 10_000,
      amountKind: "fixed",
    });
  });

  it("shared bill: anyone in the household edits and deletes; a personal one only its owner", async () => {
    const f = await family();
    const shared = await f.make();
    const mine = await f.make({ name: "Academia", belongsTo: "me" });
    const cat = (await f.bills("2026-12"))[0]?.categoryId;
    const change = {
      name: "Aluguel novo",
      amountMinor: 151_000,
      categoryId: cat,
      belongsTo: "shared",
      dueDay: 10,
      startMonth: "2026-12",
    };
    await updateBill(ctx.db, f.anaActor, shared.id, change, TODAY);
    expect((await f.bills("2026-12")).map((b) => b.name)).toContain(
      "Aluguel novo",
    );
    expect(
      await codeOf(
        updateBill(
          ctx.db,
          f.anaActor,
          mine.id,
          { ...change, belongsTo: "me" },
          TODAY,
        ),
      ),
    ).toBe("bill_not_found");
    await deleteBill(ctx.db, f.anaActor, shared.id);
    expect(await codeOf(deleteBill(ctx.db, f.anaActor, mine.id))).toBe(
      "bill_not_found",
    );
  });

  it("the bill keeps the payment method used as its default", async () => {
    const f = await family();
    await f.make({ instrumentId: f.pixLeo });
    expect((await f.bills("2026-12"))[0]?.instrumentId).toBe(f.pixLeo);
    await expect(f.make({ instrumentId: f.pixAna })).rejects.toMatchObject({
      code: "instrument_not_yours",
    });
  });

  it("the summary splits paid, to pay and overdue", async () => {
    const f = await family();
    await f.make({ name: "Aluguel", dueDay: 3 });
    await f.make({ name: "Luz", dueDay: 20, amountMinor: 20_000 });
    await f.make({ name: "Net", dueDay: 4, amountMinor: 10_000 });
    const dec = await f.bills("2026-12");
    await f.pay(dec.find((b) => b.name === "Aluguel")?.id as string, {
      amountMinor: 152_000,
    });
    const s = await f.read((tx) => monthSummary(tx, "2026-12", TODAY));
    expect(s.commitments.billsPaidMinor).toBe(152_000);
    expect(s.commitments.billsMinor).toBe(30_000); // Luz + Net, ainda a pagar
    expect(s.commitments.billsOverdueMinor).toBe(0);
    const later = await f.read((tx) =>
      monthSummary(tx, "2026-12", "2026-12-10"),
    );
    expect(later.commitments.billsOverdueMinor).toBe(10_000); // Net venceu dia 4
    expect(later.commitments.billsOverdueCount).toBe(1);
  });
});
