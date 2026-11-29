import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  auditLog,
  authUsers,
  financialAccounts,
  transactions,
} from "@/db/schema";
import { withWorkspace } from "@/db/with-workspace";
import { createHouse } from "@/domain/households/service";
import {
  type Actor,
  createTransaction,
  createTransfer,
} from "@/domain/ledger/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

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

describe.skipIf(!enabled)("auditoria (F2-20)", () => {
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

  it("criar a casa grava o membro dono no histórico", async () => {
    const rows = await history(a.workspaceId, "members", a.memberId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(rows[0]?.oldData).toBeNull();
    expect(data(rows[0]?.newData)).toMatchObject({
      display_name: "casa-a",
      role: "owner",
    });
  });

  it("criar a conta grava INSERT sem dados antigos", async () => {
    const rows = await history(a.workspaceId, "financial_accounts", account);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(rows[0]?.oldData).toBeNull();
    expect(data(rows[0]?.newData)).toMatchObject({ name: "Corrente" });
  });

  it("criar o lançamento grava o valor e quem registrou", async () => {
    const rows = await history(a.workspaceId, "transactions", txId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.operation).toBe("INSERT");
    expect(data(rows[0]?.newData)).toMatchObject({
      amount_minor: 1000,
      registered_by_member_id: a.memberId,
    });
  });

  it("alterar o lançamento grava o antes e o depois", async () => {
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

  it("a exclusão lógica aparece como UPDATE do deleted_at", async () => {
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

  it("a transferência grava INSERT", async () => {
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

  it("cada casa só lê o próprio histórico", async () => {
    const rows = await withWorkspace(ctx.db, b.workspaceId, async (tx) =>
      tx.select().from(auditLog),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.workspaceId === b.workspaceId)).toBe(true);
    expect(rows.some((r) => r.rowId === txId)).toBe(false);
  });

  it("sem casa definida, nenhum histórico aparece", async () => {
    const rows = await withWorkspace(ctx.db, newId(), async (tx) =>
      tx.select().from(auditLog),
    );
    expect(rows).toEqual([]);
  });

  it("o papel do app não altera o histórico", async () => {
    await expect(
      withWorkspace(ctx.db, a.workspaceId, (tx) =>
        tx.execute(sql`update audit_log set table_name = 'x'`),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("o papel do app não apaga o histórico", async () => {
    await expect(
      withWorkspace(ctx.db, a.workspaceId, (tx) =>
        tx.execute(sql`delete from audit_log`),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("o papel do app não grava histórico em nome de outra casa", async () => {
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

  it("nem o dono do banco altera o histórico", async () => {
    await expect(
      ctx.db.execute(sql`update audit_log set table_name = 'x'`),
    ).rejects.toMatchObject({
      cause: { message: expect.stringContaining("aceita INSERT") },
    });
  });

  it("nem o dono do banco apaga o histórico", async () => {
    await expect(
      ctx.db.execute(sql`delete from audit_log`),
    ).rejects.toMatchObject({
      cause: { message: expect.stringContaining("aceita INSERT") },
    });
  });

  it("nem o TRUNCATE esvazia o histórico", async () => {
    await expect(ctx.db.execute(sql`truncate audit_log`)).rejects.toMatchObject(
      {
        cause: { message: expect.stringContaining("aceita INSERT") },
      },
    );
  });
});
