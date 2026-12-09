import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers } from "@/core/db/schema";
import { withUser } from "@/core/db/with-user";
import { withWorkspace } from "@/core/db/with-workspace";
import { createHouse, listMyHouses } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

async function newUser(email: string) {
  const id = newId();
  await ctx.db.insert(authUsers).values({ id, name: "Teste", email });
  return id;
}

function myHouses(userId: string) {
  return withUser(ctx.db, userId, (tx) => listMyHouses(tx));
}

describe("creating the first household", () => {
  let leo: string;
  let ana: string;
  let rejected: string;
  let first: Awaited<ReturnType<typeof createHouse>>;

  beforeAll(async () => {
    ctx = await resetTestDatabase();
    leo = await newUser("leo@example.com");
    ana = await newUser("ana@example.com");
    rejected = await newUser("rejeitado@example.com");
    first = await createHouse(ctx.db, leo, {
      name: "Casa Leo e Ana",
      displayName: "Leo",
    });
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("the person sees the household and owns it", async () => {
    const houses = await myHouses(leo);
    expect(
      houses.map((h) => [
        h.workspaceId,
        h.name,
        h.role,
        h.memberId,
        h.displayName,
      ]),
    ).toEqual([
      [first.workspaceId, "Casa Leo e Ana", "owner", first.memberId, "Leo"],
    ]);
  });

  it("the holder starts linked to the owner member", async () => {
    const holderRows = await withWorkspace(ctx.db, first.workspaceId, (tx) =>
      tx.execute(sql`select id, member_id, name from holders`),
    );
    expect(holderRows.rows).toHaveLength(1);
    expect(holderRows.rows[0]).toMatchObject({
      id: first.holderId,
      member_id: first.memberId,
      name: "Leo",
    });
    const memberRows = await withWorkspace(ctx.db, first.workspaceId, (tx) =>
      tx.execute(sql`select role from members`),
    );
    expect(memberRows.rows).toEqual([{ role: "owner" }]);
  });

  it("the household starts with Brazil's locale, currency and time zone", async () => {
    const [house] = await myHouses(leo);
    expect(house).toMatchObject({
      locale: "pt-BR",
      currency: "BRL",
      timezone: "America/Sao_Paulo",
    });
  });

  it("another person can't see the created household", async () => {
    expect(await myHouses(ana)).toEqual([]);
  });

  it("the same person can have two households", async () => {
    const user = await newUser("duas@example.com");
    await createHouse(ctx.db, user, {
      name: "Casa Leo e Ana",
      displayName: "Eu",
    });
    await createHouse(ctx.db, user, { name: "Sítio", displayName: "Eu" });
    const houses = await myHouses(user);
    expect(houses.map((h) => h.name).sort()).toEqual(
      ["Casa Leo e Ana", "Sítio"].sort(),
    );
    expect(houses.every((h) => h.role === "owner")).toBe(true);
  });

  it("an empty name is rejected", async () => {
    await expect(
      createHouse(ctx.db, rejected, { name: "   ", displayName: "Leo" }),
    ).rejects.toThrow();
  });

  it("an unknown field is rejected: the role never comes from the form", async () => {
    await expect(
      createHouse(ctx.db, rejected, {
        name: "Casa",
        displayName: "Leo",
        role: "member",
      }),
    ).rejects.toThrow();
  });

  it("a non-UUID user id is rejected", async () => {
    await expect(
      createHouse(ctx.db, "abc", { name: "Casa", displayName: "Leo" }),
    ).rejects.toThrow();
  });

  it("after the rejections, nothing was created", async () => {
    expect(await myHouses(rejected)).toEqual([]);
  });
});
