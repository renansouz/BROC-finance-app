import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog } from "@/db/schema";
import { withWorkspace } from "@/db/with-workspace";
import { deleteExpense, recordExpense } from "@/domain/expenses/service";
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

// G3-02: a auditoria guarda quem mudou cada linha, não só o que mudou.
async function house() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa",
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const renan = people.find((p) => p.displayName === "Renan")?.memberId ?? "";
  const nicole = people.find((p) => p.displayName === "Nicole")?.memberId ?? "";
  await createPaymentMethods(ctx.db, workspaceId, renan, {
    items: [{ name: "Pix Renan", kind: "pix", payer: "me" }],
  });
  const [m] = await read((tx) => listPaymentMethods(tx));
  const [cat] = await read((tx) => listCategories(tx));
  const audit = (table: string, rowId: string) =>
    read((tx) =>
      tx
        .select({ op: auditLog.operation, actor: auditLog.actorMemberId })
        .from(auditLog)
        .where(and(eq(auditLog.tableName, table), eq(auditLog.rowId, rowId)))
        .orderBy(auditLog.id),
    );
  return {
    workspaceId,
    renan,
    nicole,
    instrumentId: m?.instrumentId,
    categoryId: cat?.id,
    audit,
  };
}

describe("auditoria com quem alterou (G3-02)", () => {
  it("o lançamento guarda quem criou e quem excluiu", async () => {
    const h = await house();
    const { id } = await recordExpense(
      ctx.db,
      { workspaceId: h.workspaceId, memberId: h.renan },
      {
        amountMinor: 1000,
        categoryId: h.categoryId,
        instrumentId: h.instrumentId,
        belongsTo: "me",
        purchaseDate: "2026-12-01",
        key: newId(),
      },
    );
    await deleteExpense(
      ctx.db,
      { workspaceId: h.workspaceId, memberId: h.renan },
      id,
    );
    const rows = await h.audit("transactions", id);
    expect(rows.map((r) => r.op)).toEqual(["INSERT", "UPDATE"]);
    expect(rows.every((r) => r.actor === h.renan)).toBe(true);
  });

  it("linhas de antes da mudança, ou sem pessoa definida, ficam com autor vazio", async () => {
    const h = await house();
    const rows = await h.audit("members", h.nicole);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.actor === null)).toBe(true);
  });
});
