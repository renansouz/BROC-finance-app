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
  payStatement,
  StatementPaymentError,
} from "@/modules/finance/credit/statement-payments";
import { listStatements } from "@/modules/finance/credit/statements";
import { recordExpense } from "@/modules/finance/expenses/service";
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
  const actor = { workspaceId, memberId: leo.memberId };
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

describe("statement payment (FR-09)", () => {
  it("paying in full marks the statement paid and isn't an expense", async () => {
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

  it("a partial payment adds up and leaves the rest open", async () => {
    const f = await family();
    await f.pay({ amountMinor: 4_000 });
    await f.pay({ amountMinor: 3_000 });
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(7_000);
  });

  it("can't pay more than the statement owes", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ amountMinor: 10_001 }))).toBe(
      "amount_exceeds_open",
    );
    await f.pay();
    expect(await codeOf(f.pay({ amountMinor: 1 }))).toBe("amount_exceeds_open");
  });

  it("a statement that doesn't exist can't be paid", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ statementMonth: "2026-11" }))).toBe(
      "statement_not_found",
    );
    expect(await codeOf(f.pay({ cardAccountId: f.pix }))).toBe(
      "statement_not_found",
    );
  });

  it("only from checking or cash: not from the card, not from VR", async () => {
    const f = await family();
    expect(await codeOf(f.pay({ fromAccountId: f.card }))).toBe(
      "invalid_source",
    );
    expect(await codeOf(f.pay({ fromAccountId: f.vr }))).toBe("invalid_source");
    await f.pay({ fromAccountId: f.cash, amountMinor: 1_000 });
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(1_000);
  });

  it("the same key saves one payment (double click)", async () => {
    const f = await family();
    const key = newId();
    const a = await f.pay({ key });
    const b = await f.pay({ key });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    const [dec] = await f.statements();
    expect(dec?.paidMinor).toBe(10_000);
  });

  it("invalid input is rejected", async () => {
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

  it("another household can't pay this statement", async () => {
    const a = await family();
    const b = await family();
    expect(await codeOf(b.pay({ cardAccountId: a.card }))).toBe(
      "statement_not_found",
    );
  });

  it("the statement total doesn't change with the payment", async () => {
    const f = await family();
    await f.pay({ amountMinor: 2_500 });
    const list = await f.statements();
    expect(list.map((s) => s.totalMinor)).toEqual([10_000, 10_000, 10_000]);
  });
});
