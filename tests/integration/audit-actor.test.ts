import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog } from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { newId } from "@/lib/ids";
import {
  deleteExpense,
  recordExpense,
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

async function house() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa",
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const leo = people.find((p) => p.displayName === "Leo")?.memberId ?? "";
  const ana = people.find((p) => p.displayName === "Ana")?.memberId ?? "";
  await createPaymentMethods(ctx.db, workspaceId, leo, {
    items: [{ name: "Pix Leo", kind: "pix", payer: "me" }],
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
    leo,
    ana,
    instrumentId: m?.instrumentId,
    categoryId: cat?.id,
    audit,
  };
}

describe("audit with who changed it", () => {
  it("the entry keeps who created and who deleted it", async () => {
    const h = await house();
    const { id } = await recordExpense(
      ctx.db,
      { workspaceId: h.workspaceId, memberId: h.leo },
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
      { workspaceId: h.workspaceId, memberId: h.leo },
      id,
    );
    const rows = await h.audit("transactions", id);
    expect(rows.map((r) => r.op)).toEqual(["INSERT", "UPDATE"]);
    expect(rows.every((r) => r.actor === h.leo)).toBe(true);
  });

  it("rows from before the change, or without a person set, have an empty author", async () => {
    const h = await house();
    const rows = await h.audit("members", h.ana);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.actor === null)).toBe(true);
  });
});
