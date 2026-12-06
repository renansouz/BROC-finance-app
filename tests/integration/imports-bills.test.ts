import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { plannedBills, recurrenceRules, transactions } from "@/db/schema";
import { withWorkspace } from "@/db/with-workspace";
import { houseToday, listBills } from "@/domain/bills/service";
import { listMonth } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listPeople,
} from "@/domain/households/service";
import { importSheet, undoImport } from "@/domain/imports/service";
import {
  SHEET_HEADER_WITH_INSTALLMENTS,
  SHEET_HEADER_WITH_KIND,
} from "@/domain/imports/sheet";
import { createPaymentMethods } from "@/domain/payments/service";
import { messagesFor } from "@/i18n";
import { addMonths } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

const H = SHEET_HEADER_WITH_KIND.join(";");
const labels = messagesFor("pt-BR").categories as Record<string, string>;
const br = (iso: string) => iso.split("-").reverse().join("/");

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
  if (!renan) throw new Error("pessoa");
  await createPaymentMethods(ctx.db, workspaceId, renan.memberId, {
    items: [{ name: "Pix Renan", kind: "pix", payer: "shared" }],
  });
  const actor = { workspaceId, memberId: renan.memberId };
  const today = await read((tx) => houseToday(tx));
  const m0 = today.slice(0, 7);
  const m1 = addMonths(`${m0}-01`, -1).slice(0, 7);
  const m2 = addMonths(`${m0}-01`, -2).slice(0, 7);
  const next = addMonths(`${m0}-01`, 1).slice(0, 7);
  return {
    workspaceId,
    actor,
    m0,
    m1,
    m2,
    next,
    run: (text: string) =>
      importSheet(ctx.db, actor, {
        text,
        family: true,
        categoryLabels: labels,
      }),
    rules: () =>
      read((tx) =>
        tx
          .select()
          .from(recurrenceRules)
          .where(isNull(recurrenceRules.deletedAt)),
      ),
    planned: (m: string) =>
      read((tx) =>
        tx
          .select()
          .from(plannedBills)
          .where(eq(plannedBills.month, `${m}-01`)),
      ),
    bills: (m: string) => read((tx) => listBills(tx, m)),
    month: (m: string) => read((tx) => listMonth(tx, m)),
    expense: (id: string) =>
      read((tx) =>
        tx
          .select({ deletedAt: transactions.deletedAt })
          .from(transactions)
          .where(and(eq(transactions.id, id))),
      ),
  };
}

const sheetOf = (f: Awaited<ReturnType<typeof family>>) =>
  [
    H,
    `${br(`${f.m2}-05`)};Moradia;Nós;Aluguel;1.500,00;Pix Renan;Fixa`,
    `${br(`${f.m1}-05`)};Moradia;Nós;Aluguel;1.550,00;Pix Renan;Fixa`,
    `${br(`${f.m0}-01`)};Moradia;Nós;Aluguel;1.632,29;Pix Renan;Fixa`,
    `${br(`${f.m0}-01`)};Moradia;Nós;Internet;99,90;Pix Renan;Fixa`,
    `${br(`${f.m0}-01`)};Lazer;Nós;Cinema;45,00;Pix Renan;Comum`,
  ].join("\n");

describe("importar contas fixas pela coluna Tipo", () => {
  it("cada nome Fixa vira uma conta fixa, e o gasto de cada linha é gravado", async () => {
    const f = await family();
    const r = await f.run(sheetOf(f));
    expect(r).toMatchObject({ ok: true, imported: 5 });
    const rules = await f.rules();
    expect(rules.map((x) => x.name).sort()).toEqual(["Aluguel", "Internet"]);
    const aluguel = rules.find((x) => x.name === "Aluguel");
    expect(aluguel).toMatchObject({
      amountMinor: 163_229, // o valor mais recente
      dueDay: 1, // o dia da linha mais recente
      startMonth: `${f.m2}-01`, // o mês mais antigo
      ownership: "shared",
    });
    expect((await f.month(f.m1)).totalMinor).toBe(155_000);
  });

  it("valores diferentes entre os meses viram conta de valor variável; um valor só fica fixo", async () => {
    const f = await family();
    await f.run(sheetOf(f));
    const rules = await f.rules();
    expect(rules.find((x) => x.name === "Aluguel")?.amountKind).toBe(
      "variable",
    );
    expect(rules.find((x) => x.name === "Internet")?.amountKind).toBe("fixed");
  });

  it("o mês atual já vem pago, ligado ao gasto, e o próximo fica previsto", async () => {
    const f = await family();
    await f.run(sheetOf(f));
    const now = await f.planned(f.m0);
    expect(now.map((b) => b.status)).toEqual(["paid", "paid"]);
    expect(now.every((b) => b.transactionId !== null)).toBe(true);
    const aluguelNow = (await f.bills(f.m0)).find((b) => b.name === "Aluguel");
    expect(aluguelNow).toMatchObject({ status: "paid", amountMinor: 163_229 });
    const aluguelNext = (await f.bills(f.next)).find(
      (b) => b.name === "Aluguel",
    );
    expect(aluguelNext).toMatchObject({
      status: "planned",
      amountMinor: 163_229,
    });
  });

  it("meses que já passaram ficam só como gasto, sem conta prevista", async () => {
    const f = await family();
    await f.run(sheetOf(f));
    expect(await f.planned(f.m1)).toEqual([]);
    expect(await f.planned(f.m2)).toEqual([]);
  });

  it("importar de novo o mesmo nome não duplica a conta fixa", async () => {
    const f = await family();
    await f.run(sheetOf(f));
    const more = `${H}\n${br(`${addMonths(`${f.m2}-01`, -1).slice(0, 7)}-05`)};Moradia;Nós;aluguel;1.400,00;Pix Renan;Fixa`;
    expect(await f.run(more)).toMatchObject({ ok: true, imported: 1 });
    expect(
      (await f.rules()).filter((x) => x.name.toLowerCase() === "aluguel"),
    ).toHaveLength(1);
  });

  it("desfazer a importação devolve o previsto do mês atual para 'a pagar'", async () => {
    const f = await family();
    const r = await f.run(sheetOf(f));
    if (!r.ok) throw new Error("importação");
    await undoImport(ctx.db, f.actor, r.batchId);
    const now = await f.planned(f.m0);
    expect(now.map((b) => b.status)).toEqual(["planned", "planned"]);
    expect(now.every((b) => b.transactionId === null)).toBe(true);
    expect((await f.month(f.m0)).totalMinor).toBe(0);
  });

  it("sem a coluna Tipo (padrão antigo) nada vira conta fixa", async () => {
    const f = await family();
    const old = `Data;Categoria;Pessoa;Descrição;Valor;Meio\n${br(`${f.m0}-01`)};Moradia;Nós;Aluguel;1.500,00;Pix Renan`;
    expect(await f.run(old)).toMatchObject({ ok: true, imported: 1 });
    expect(await f.rules()).toEqual([]);
  });
});

describe("importar compra parcelada pela coluna Parcelas", () => {
  it("grava a compra com as parcelas nas faturas, só no cartão de crédito", async () => {
    const f = await family();
    await createPaymentMethods(ctx.db, f.workspaceId, f.actor.memberId, {
      items: [
        {
          name: "Cartão Renan",
          kind: "credit",
          payer: "me",
          closingDay: 5,
          dueDay: 12,
        },
      ],
    });
    const HI = SHEET_HEADER_WITH_INSTALLMENTS.join(";");
    const ok = await f.run(
      `${HI}\n${br(`${f.m0}-02`)};Lazer;Nós;TV;900,00;Cartão Renan;Comum;3`,
    );
    expect(ok).toMatchObject({ ok: true, imported: 1 });
    const { rows } = await ctx.pool.query(
      "select count(*)::int as n, sum(amount_minor)::int as total from installments where workspace_id = $1 and deleted_at is null",
      [f.workspaceId],
    );
    expect(rows[0]).toEqual({ n: 3, total: 90_000 });
    expect((await f.month(f.m0)).totalMinor).toBe(90_000); // a compra inteira no mês dela
    const pix = await f.run(
      `${HI}\n${br(`${f.m0}-03`)};Lazer;Nós;Jogo;50,00;Pix Renan;Comum;2`,
    );
    expect(pix).toMatchObject({ ok: false, reason: "rows" });
  });
});
