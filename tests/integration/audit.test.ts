import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  auditLog,
  authUsers,
  financialAccounts,
  transactions,
} from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import { createHouse } from "@/core/households/service";
import { newId } from "@/lib/ids";
import {
  type Actor,
  createTransaction,
  createTransfer,
} from "@/modules/finance/ledger/service";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FORBIDDEN = "42501";

type House = Awaited<ReturnType<typeof createHouse>>;

async function newHouse(label: string): Promise<House> {
  const userId = newId();
  await ctx.db
    .insert(authUsers)
    .values({ id: userId, name: label, email: `${label}@example.com` });
  return createHouse(ctx.db, userId, { name: label, displayName: label });
}

async function addAccount(ws: string, name: string) {
  const id = newId();
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx
      .insert(financialAccounts)
      .values({ id, workspaceId: ws, name, type: "checking" });
  });
  return id;
}

function actor(h: House): Actor {
  return { workspaceId: h.workspaceId, memberId: h.memberId };
}

function history(ws: string, table: string, rowId: string) {
  return withWorkspace(ctx.db, ws, async (tx) =>
    tx
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.tableName, table), eq(auditLog.rowId, rowId)))
      .orderBy(auditLog.id),
  );
}

const data = (v: unknown) => v as Record<string, unknown>;

describe("audit", () => {
  let a: House;
  let b: House;
  let account: string;
  let account2: string;
  let txId: string;

  beforeAll(async () => {
    ctx = await resetTestDatabase();
    a = await newHouse("casa-a");
    b = await newHouse("casa-b");
    account = await addAccount(a.workspaceId, "Corrente");
    account2 = await addAccount(a.workspaceId, "Poupança");
    const row = await withWorkspace(ctx.db, a.workspaceId, (tx) =>
      createTransaction(tx, actor(a), {
        kind: "expense",
        amountMinor: 1000,
        purchaseDate: "2026-11-10",
        accountId: account,
      }),
    );
    txId = row.id;
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("creating a household logs the owner member", async () => {
    const rows = await history(a.workspaceId, "members", a.memberId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(rows[0]?.oldData).toBeNull();
    expect(data(rows[0]?.newData)).toMatchObject({
      display_name: "casa-a",
      role: "owner",
    });
  });

  it("creating an account logs an INSERT with no old data", async () => {
    const rows = await history(a.workspaceId, "financial_accounts", account);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(rows[0]?.oldData).toBeNull();
    expect(data(rows[0]?.newData)).toMatchObject({ name: "Corrente" });
  });

  it("creating an entry logs the amount and who recorded it", async () => {
    const rows = await history(a.workspaceId, "transactions", txId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(data(rows[0]?.newData)).toMatchObject({
      amount_minor: 1000,
      registered_by_member_id: a.memberId,
    });
  });

  it("updating an entry logs before and after", async () => {
    await withWorkspace(ctx.db, a.workspaceId, async (tx) => {
      await tx
        .update(transactions)
        .set({ description: "mercado" })
        .where(eq(transactions.id, txId));
    });
    const rows = await history(a.workspaceId, "transactions", txId);
    expect(rows.map((r) => r.operation)).toEqual(["INSERT", "UPDATE"]);
    expect(data(rows[1]?.oldData).description).toBeNull();
    expect(data(rows[1]?.newData).description).toBe("mercado");
  });

  it("a soft delete shows up as an UPDATE of deleted_at", async () => {
    await withWorkspace(ctx.db, a.workspaceId, async (tx) => {
      await tx
        .update(transactions)
        .set({ deletedAt: new Date() })
        .where(eq(transactions.id, txId));
    });
    const rows = await history(a.workspaceId, "transactions", txId);
    const last = rows[rows.length - 1];
    expect(last?.operation).toBe("UPDATE");
    expect(data(last?.oldData).deleted_at).toBeNull();
    expect(data(last?.newData).deleted_at).not.toBeNull();
  });

  it("a transfer logs an INSERT", async () => {
    const t = await withWorkspace(ctx.db, a.workspaceId, (tx) =>
      createTransfer(tx, actor(a), {
        fromAccountId: account,
        toAccountId: account2,
        amountMinor: 500,
        transferDate: "2026-11-11",
      }),
    );
    const rows = await history(a.workspaceId, "transfers", t.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(data(rows[0]?.newData)).toMatchObject({ amount_minor: 500 });
  });

  it("each household only reads its own history", async () => {
    const rows = await withWorkspace(ctx.db, b.workspaceId, async (tx) =>
      tx.select().from(auditLog),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.workspaceId === b.workspaceId)).toBe(true);
    expect(rows.some((r) => r.rowId === txId)).toBe(false);
  });

  it("without a household set, no history shows up", async () => {
    const rows = await withWorkspace(ctx.db, newId(), async (tx) =>
      tx.select().from(auditLog),
    );
    expect(rows).toEqual([]);
  });

  it("the app role can't update the history", async () => {
    await expect(
      withWorkspace(ctx.db, a.workspaceId, (tx) =>
        tx.execute(sql`update audit_log set table_name = 'x'`),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("the app role can't delete the history", async () => {
    await expect(
      withWorkspace(ctx.db, a.workspaceId, (tx) =>
        tx.execute(sql`delete from audit_log`),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("the app role can't write history for another household", async () => {
    await expect(
      withWorkspace(ctx.db, a.workspaceId, async (tx) => {
        await tx.insert(auditLog).values({
          workspaceId: b.workspaceId,
          tableName: "transactions",
          rowId: newId(),
          operation: "INSERT",
        });
      }),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("not even the DB owner can update the history", async () => {
    await expect(
      ctx.db.execute(sql`update audit_log set table_name = 'x'`),
    ).rejects.toMatchObject({
      cause: { message: expect.stringContaining("aceita INSERT") },
    });
  });

  it("not even the DB owner can delete the history", async () => {
    await expect(
      ctx.db.execute(sql`delete from audit_log`),
    ).rejects.toMatchObject({
      cause: { message: expect.stringContaining("aceita INSERT") },
    });
  });

  it("not even TRUNCATE empties the history", async () => {
    await expect(ctx.db.execute(sql`truncate audit_log`)).rejects.toMatchObject(
      {
        cause: { message: expect.stringContaining("aceita INSERT") },
      },
    );
  });
});
