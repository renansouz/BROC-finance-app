import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authUsers,
  financialAccounts,
  members,
  workspaces,
} from "@/core/db/schema";
import { withUser } from "@/core/db/with-user";
import { withWorkspace } from "@/core/db/with-workspace";
import { listMyHouses } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FORBIDDEN = "42501";

const leo = newId();
const ana = newId();
const stranger = newId();
const houseA = newId();
const houseB = newId();
const houseGone = newId();
const leoInA = newId();
const leoInB = newId();

describe("the person's households at sign-in", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    const db = ctx.db;
    await db.insert(authUsers).values([
      { id: leo, name: "Leo", email: "leo@example.com" },
      { id: ana, name: "Ana", email: "ana@example.com" },
      { id: stranger, name: "Estranho", email: "estranho@example.com" },
    ]);
    await db.insert(workspaces).values([
      { id: houseA, name: "Casa A" },
      { id: houseB, name: "Casa B" },
      { id: houseGone, name: "Casa apagada", deletedAt: new Date() },
    ]);
    await db.insert(members).values([
      {
        id: leoInA,
        workspaceId: houseA,
        userId: leo,
        role: "owner",
        displayName: "Leo",
      },
      {
        id: leoInB,
        workspaceId: houseB,
        userId: leo,
        role: "member",
        displayName: "Leo",
      },
      {
        id: newId(),
        workspaceId: houseGone,
        userId: leo,
        role: "owner",
        displayName: "Leo",
      },
      {
        id: newId(),
        workspaceId: houseA,
        userId: ana,
        role: "member",
        displayName: "Ana",
      },
      {
        id: newId(),
        workspaceId: houseB,
        userId: ana,
        role: "member",
        displayName: "Ana",
        deletedAt: new Date(),
      },
    ]);
    await db.insert(financialAccounts).values({
      id: newId(),
      workspaceId: houseA,
      name: "Corrente",
      type: "checking",
    });
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("returns the person's active households with their role in each", async () => {
    const houses = await withUser(ctx.db, leo, (tx) => listMyHouses(tx));
    expect(houses.map((h) => [h.name, h.role, h.memberId])).toEqual([
      ["Casa A", "owner", leoInA],
      ["Casa B", "member", leoInB],
    ]);
  });

  it("a deleted membership doesn't show", async () => {
    const houses = await withUser(ctx.db, ana, (tx) => listMyHouses(tx));
    expect(houses.map((h) => h.name)).toEqual(["Casa A"]);
  });

  it("someone without a household gets an empty list", async () => {
    const houses = await withUser(ctx.db, stranger, (tx) => listMyHouses(tx));
    expect(houses).toEqual([]);
  });

  it("without a user set, nothing shows", async () => {
    const houses = await withWorkspace(ctx.db, newId(), (tx) =>
      listMyHouses(tx),
    );
    expect(houses).toEqual([]);
  });

  it("the person only sees their own member rows, never others'", async () => {
    const res = await withUser(ctx.db, leo, (tx) =>
      tx.execute(
        sql`select count(*)::int as n from members where user_id <> ${leo}::uuid`,
      ),
    );
    expect(res.rows[0]).toMatchObject({ n: 0 });
  });

  it("the sign-in key doesn't open household data", async () => {
    const res = await withUser(ctx.db, leo, (tx) =>
      tx.execute(sql`select count(*)::int as n from financial_accounts`),
    );
    expect(res.rows[0]).toMatchObject({ n: 0 });
  });

  it("the sign-in key doesn't write to members", async () => {
    await expect(
      withUser(ctx.db, leo, (tx) =>
        tx.execute(
          sql`insert into members (id, workspace_id, user_id, role, display_name) values (${newId()}::uuid, ${houseA}::uuid, ${leo}::uuid, 'owner', 'Invasor')`,
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("the sign-in key doesn't change the household", async () => {
    const res = await withUser(ctx.db, leo, (tx) =>
      tx.execute(sql`update workspaces set name = 'Trocada' returning id`),
    );
    expect(res.rows).toHaveLength(0);
  });

  it("the user id must be a UUID", async () => {
    await expect(withUser(ctx.db, "abc", async () => 1)).rejects.toThrow(
      RangeError,
    );
  });
});
