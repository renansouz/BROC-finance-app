import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import { createBill } from "@/domain/bills/service";
import { recordExpense } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import {
  createIncome,
  deleteIncome,
  ensureIncomes,
  listIncomes,
  receiveIncome,
  setIncomeSkipped,
  undoIncomeReceived,
  updateIncome,
} from "@/domain/income/service";
import {
  createPaymentMethods,
  listMyPaymentMethods,
} from "@/domain/payments/service";
import { monthSummary } from "@/domain/reports/month";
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
    items: [{ name: "Pix Renan", kind: "pix", payer: "me" }],
  });
  const pix = (await read((tx) => listMyPaymentMethods(tx, renan)))[0]
    ?.instrumentId as string;
  const cat = (await read((tx) => listCategories(tx)))[0]?.id as string;
  const actor = { workspaceId, memberId: renan };
  const nicoleActor = { workspaceId, memberId: nicole };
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
    nicoleActor,
    pix,
    cat,
    make,
    list: (m: string) => read((tx) => listIncomes(tx, m)),
    summary: (m: string, today = TODAY) =>
      read((tx) => monthSummary(tx, m, today)),
  };
}

describe("receitas previstas", () => {
  it("gera o previsto do mês e do seguinte, sem duplicar", async () => {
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

  it("recebi: grava o valor e a data reais; desfazer volta para previsto", async () => {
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

  it("não vira gasto nem mexe no consumo do mês", async () => {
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

  it("pular tira da previsão e pode ser desfeito", async () => {
    const f = await family();
    await f.make();
    const [inc] = await f.list("2026-12");
    await setIncomeSkipped(ctx.db, f.actor, inc?.id as string, true);
    expect((await f.summary("2026-12")).forecast.incomeMinor).toBe(0);
    await setIncomeSkipped(ctx.db, f.actor, inc?.id as string, false);
    expect((await f.summary("2026-12")).forecast.incomeMinor).toBe(500_000);
  });

  it("sobra prevista = receitas - gastos do mês - contas a pagar - parcelas antigas", async () => {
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

  it("sem nenhuma receita cadastrada, avisa que não há previsão", async () => {
    const f = await family();
    expect((await f.summary("2026-12")).forecast.hasIncome).toBe(false);
  });

  it("receita só dela: só ela altera; a da casa, qualquer um; pessoa de fora não vê", async () => {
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
      await codeOf(updateIncome(ctx.db, f.nicoleActor, mine.id, change, TODAY)),
    ).toBe("income_not_found");
    await updateIncome(ctx.db, f.nicoleActor, shared.id, change, TODAY);
    expect(await codeOf(deleteIncome(ctx.db, f.nicoleActor, mine.id))).toBe(
      "income_not_found",
    );
    await deleteIncome(ctx.db, f.actor, mine.id);
    const other = await family();
    expect(await other.list("2026-12")).toEqual([]);
  });

  it("entrada inválida é recusada", async () => {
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
