import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteAccount, exportMyData } from "@/core/account/service";
import { authUsers, authVerifications } from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { acceptInvite, createInvite } from "@/core/invites/service";
import { newId } from "@/lib/ids";
import { createBill } from "@/modules/finance/bills/service";
import { recordExpense } from "@/modules/finance/expenses/service";
import {
  createPaymentMethods,
  listMyPaymentMethods,
} from "@/modules/finance/payments/service";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

// Household with data in several tables. With `second`, Ana also has a login.
async function house(second = false) {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa Segredo",
    displayName: "Leo Segredo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const people = await read((tx) => listPeople(tx));
  const leo = people.find((p) => p.displayName.startsWith("Leo"))
    ?.memberId as string;
  const ana = people.find((p) => p.displayName === "Ana")?.memberId as string;
  await createPaymentMethods(ctx.db, workspaceId, leo, {
    items: [{ name: "Pix Leo Segredo", kind: "pix", payer: "me" }],
  });
  const pix = (await read((tx) => listMyPaymentMethods(tx, leo)))[0]
    ?.instrumentId as string;
  const cat = (await read((tx) => listCategories(tx)))[0]?.id as string;
  const actor = { workspaceId, memberId: leo };
  await recordExpense(ctx.db, actor, {
    key: newId(),
    amountMinor: 5000,
    categoryId: cat,
    instrumentId: pix,
    belongsTo: "me",
    purchaseDate: "2026-12-02",
    installments: 1,
  });
  await createBill(
    ctx.db,
    actor,
    {
      name: "Aluguel",
      amountMinor: 100000,
      categoryId: cat,
      belongsTo: "shared",
      dueDay: 10,
      startMonth: "2026-12",
    },
    "2026-12-04",
  );
  let anaUser: string | undefined;
  if (second) {
    anaUser = newId();
    await addAuthUser(ctx.db, anaUser);
    const inv = await createInvite(ctx.db, workspaceId, leo, ana);
    await acceptInvite(ctx.db, anaUser, inv.token);
  }
  return { userId, anaUser, workspaceId, leo, ana, actor, cat, pix };
}

const TABLES = [
  "transactions",
  "members",
  "holders",
  "financial_accounts",
  "instruments",
  "recurrence_rules",
  "planned_bills",
  "categories",
  "audit_log",
];
const count = async (table: string, ws: string) =>
  Number(
    (
      await ctx.pool.query(
        `select count(*)::int as n from ${table} where ${table === "workspaces" ? "id" : "workspace_id"} = $1`,
        [ws],
      )
    ).rows[0].n,
  );

describe("delete account", () => {
  it("last person with a login: deletes the whole household, the log and the login", async () => {
    const mine = await house();
    const other = await house();
    const before = await Promise.all(
      TABLES.map((t) => count(t, other.workspaceId)),
    );
    await ctx.db.insert(authVerifications).values({
      id: newId(),
      identifier: `${mine.userId}@example.com`,
      value: "x",
      expiresAt: new Date(Date.now() + 1000),
    });
    const r = await deleteAccount(ctx.db, mine.userId);
    expect(r).toEqual({ deletedHouses: 1, leftHouses: 0 });
    for (const t of TABLES) expect(await count(t, mine.workspaceId)).toBe(0);
    expect(await count("workspaces", mine.workspaceId)).toBe(0);
    expect(
      await ctx.db
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, mine.userId)),
    ).toEqual([]);
    expect(
      (
        await ctx.db
          .select()
          .from(authVerifications)
          .where(eq(authVerifications.identifier, `${mine.userId}@example.com`))
      ).length,
    ).toBe(0);
    const after = await Promise.all(
      TABLES.map((t) => count(t, other.workspaceId)),
    );
    expect(after).toEqual(before);
  });

  it("household with another login: it stays, the person leaves without a name", async () => {
    const h = await house(true);
    const r = await deleteAccount(ctx.db, h.userId);
    expect(r).toEqual({ deletedHouses: 0, leftHouses: 1 });
    expect(await count("workspaces", h.workspaceId)).toBe(1);
    const people = await withWorkspace(ctx.db, h.workspaceId, (tx) =>
      listPeople(tx),
    );
    expect(people.map((p) => p.displayName)).not.toContain("Leo Segredo");
    expect(people.map((p) => p.displayName)).toContain("Ana");
    expect(await count("transactions", h.workspaceId)).toBeGreaterThan(0);
    expect(await count("recurrence_rules", h.workspaceId)).toBe(1);
    for (const t of [
      "members",
      "holders",
      "financial_accounts",
      "instruments",
    ]) {
      const { rows } = await ctx.pool.query(
        `select count(*)::int as n from ${t} where workspace_id = $1 and to_jsonb(${t})::text ilike '%Segredo%'`,
        [h.workspaceId],
      );
      expect(rows[0].n).toBe(0);
    }
    const log = await ctx.pool.query(
      `select count(*)::int as n from audit_log where workspace_id = $1 and (coalesce(old_data::text,'') || coalesce(new_data::text,'')) ilike '%Segredo%'`,
      [h.workspaceId],
    );
    expect(log.rows[0].n).toBe(0);
    const left = await ctx.pool.query(
      `select count(*)::int as n from audit_log where workspace_id = $1 and actor_member_id = $2`,
      [h.workspaceId, h.leo],
    );
    expect(left.rows[0].n).toBe(0);
    expect(
      await ctx.db.select().from(authUsers).where(eq(authUsers.id, h.userId)),
    ).toEqual([]);
    expect(
      (
        await ctx.db
          .select()
          .from(authUsers)
          .where(eq(authUsers.id, h.anaUser as string))
      ).length,
    ).toBe(1);
  });

  it("user without a household or unknown user: doesn't break", async () => {
    const lone = newId();
    await addAuthUser(ctx.db, lone);
    expect(await deleteAccount(ctx.db, lone)).toEqual({
      deletedHouses: 0,
      leftHouses: 0,
    });
    await expect(deleteAccount(ctx.db, "x")).rejects.toBeDefined();
  });
});

describe("export my data", () => {
  it("returns the person's household data, without invite tokens or other households", async () => {
    const h = await house(true);
    const other = await house();
    const out = await exportMyData(ctx.db, {
      workspaceId: h.workspaceId,
      memberId: h.leo,
    });
    expect(out.transactions).toHaveLength(1);
    expect(out.recurrenceRules).toHaveLength(1);
    expect(
      out.members.map((m: { displayName: string }) => m.displayName),
    ).toContain("Ana");
    expect(JSON.stringify(out)).not.toContain("tokenHash");
    expect(JSON.stringify(out)).not.toContain(other.workspaceId);
    expect(out.exportedAt).toBeTruthy();
    void sql;
  });
});
