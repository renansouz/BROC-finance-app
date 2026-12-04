import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  payStatement,
  StatementPaymentError,
} from "@/domain/credit/statement-payments";
import { listStatements } from "@/domain/credit/statements";
import { recordExpense } from "@/domain/expenses/service";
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
      { name: "Dinheiro", kind: "cash", payer: "me" },
      { name: "VR", kind: "benefit", payer: "me" },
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
  const by = (n: string) => methods.find((m) => m.name === n);
  const card = by("Crédito A")?.accountId as string;
  const pix = by("Pix")?.accountId as string;
  await recordExpense(ctx.db, actor, {
    amountMinor: 30_000,
    categoryId: cats.find((c) => c.systemKey === "leisure")?.id,
    instrumentId: by("Crédito A")?.instrumentId,
    belongsTo: "shared",
    purchaseDate: "2026-12-05",
    installments: 3,
    key: newId(),
  });
  const pay = (extra: Record<string, unknown> = {}) =>
    payStatement(ctx.db, actor, {
      cardAccountId: card,
      statementMonth: "2026-12",
      fromAccountId: pix,
      amountMinor: 10_000,
      paidDate: "2026-12-18",
      key: newId(),
      ...extra,
    });
  const statements = () => read((tx) => listStatements(tx, "2000-01-01"));
  return {
    workspaceId,
    actor,
    card,
    pix,
    cash: by("Dinheiro")?.accountId as string,
    vr: by("VR")?.accountId as string,
    pay,
    statements,
    read,
  };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("pagamento de fatura (FR-09)", () => {
  it("pagar tudo marca a fatura como paga e não vira despesa", async () => {
    const f = await family();
    const before = await f.read(
      (tx) =>
        tx.execute(
          sql`select count(*)::int as n from transactions`,
        ) as Promise<{
          rows: { n: number }[];
        }>,
    );
    await f.pay();
    const [dec] = await f.statements();
    expect(dec).toMatchObject({
      statementMonth: "2026-12",
      totalMinor: 10_000,
      paidMinor: 10_000,
    });
    const after = await f.read(
      (tx) =>
        tx.execute(
          sql`select count(*)::int as n from transactions`,
        ) as Promise<{
          rows: { n: number }[];
        }>,
    );
    expect(after.rows[0]?.n).toBe(before.rows[0]?.n);
  });

  it("pagamento parcial soma e deixa o resto em aberto", async () => {
    const f = await family();
    await f.pay({ amountMinor: 4_000 });
    await f.pay({ amountMinor: 3_000 });
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(7_000);
  });

  it("não paga mais do que a fatura deve", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ amountMinor: 10_001 }))).toBe(
      "amount_exceeds_open",
    );
    await f.pay();
    expect(await codeOf(f.pay({ amountMinor: 1 }))).toBe("amount_exceeds_open");
  });

  it("fatura que não existe não recebe pagamento", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ statementMonth: "2026-11" }))).toBe(
      "statement_not_found",
    );
    expect(await codeOf(f.pay({ cardAccountId: f.pix }))).toBe(
      "statement_not_found",
    );
  });

  it("só sai de conta corrente ou dinheiro: nem do cartão, nem do VR", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ fromAccountId: f.card }))).toBe(
      "invalid_source",
    );
    expect(await codeOf(f.pay({ fromAccountId: f.vr }))).toBe("invalid_source");
    await f.pay({ fromAccountId: f.cash, amountMinor: 1_000 });
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(1_000);
  });

  it("a mesma chave grava um pagamento só (clique duplo)", async () => {
    const f = await family();
    const key = newId();
    const a = await f.pay({ key });
    const b = await f.pay({ key });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(10_000);
  });

  it("entrada inválida é recusada", async () => {
    const f = await family();
    for (const bad of [
      { amountMinor: 0 },
      { amountMinor: 1.5 },
      { statementMonth: "2026-13" },
      { paidDate: "2026-02-30" },
      { cardAccountId: "x" },
    ]) {
      await expect(f.pay(bad)).rejects.toBeDefined();
    }
    expect(StatementPaymentError).toBeDefined();
  });

  it("outra casa não paga a fatura desta", async () => {
    const a = await family();
    const b = await family();
    expect(await codeOf(b.pay({ cardAccountId: a.card }))).toBe(
      "statement_not_found",
    );
  });

  it("o total da fatura não muda com o pagamento", async () => {
    const f = await family();
    await f.pay({ amountMinor: 2_500 });
    const list = await f.statements();
    expect(list.map((s) => s.totalMinor)).toEqual([10_000, 10_000, 10_000]);
  });
});
