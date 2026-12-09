import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withUser } from "@/core/db/with-user";
import { createFirstHouse, listMyHouses } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

describe("createFirstHouse (sign-up: one household, even with a double click)", () => {
  let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  });
  afterAll(async () => {
    await ctx.pool.end();
  });

  const housesOf = (id: string) =>
    withUser(ctx.db, id, (tx) => listMyHouses(tx));

  let userId: string;
  beforeEach(async () => {
    userId = newId();
    await addAuthUser(ctx.db, userId);
  });

  it("creates the first household", async () => {
    const r = await createFirstHouse(ctx.db, userId, {
      name: "Nossa casa",
      displayName: "Leo",
    });
    expect(r.created).toBe(true);
  });

  it("the second call returns the same household and creates no other", async () => {
    const a = await createFirstHouse(ctx.db, userId, {
      name: "Casa A",
      displayName: "Leo",
    });
    const b = await createFirstHouse(ctx.db, userId, {
      name: "Casa B",
      displayName: "Leo",
    });
    expect(b).toEqual({ workspaceId: a.workspaceId, created: false });
    expect(await housesOf(userId)).toHaveLength(1);
  });

  it("two concurrent calls create a single household", async () => {
    const [a, b] = await Promise.all([
      createFirstHouse(ctx.db, userId, {
        name: "Paralela",
        displayName: "Leo",
      }),
      createFirstHouse(ctx.db, userId, {
        name: "Paralela",
        displayName: "Leo",
      }),
    ]);
    expect(a.workspaceId).toBe(b.workspaceId);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    expect(await housesOf(userId)).toHaveLength(1);
  });
});

describe("solo or family usage", () => {
  let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  });
  afterAll(async () => {
    await ctx.pool.end();
  });

  const housesOf = (id: string) =>
    withUser(ctx.db, id, (tx) => listMyHouses(tx));

  it("stores the chosen usage and returns it in the list", async () => {
    const solo = newId();
    const family = newId();
    await addAuthUser(ctx.db, solo);
    await addAuthUser(ctx.db, family);
    await createFirstHouse(ctx.db, solo, {
      name: "Leo",
      displayName: "Leo",
      kind: "individual",
    });
    await createFirstHouse(ctx.db, family, {
      name: "Família Silva",
      displayName: "Ana",
      kind: "family",
    });
    expect((await housesOf(solo)).map((h) => h.kind)).toEqual(["individual"]);
    expect((await housesOf(family)).map((h) => h.kind)).toEqual(["family"]);
  });

  it("no choice means family (the product promises couples)", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await createFirstHouse(ctx.db, id, { name: "Casa", displayName: "Leo" });
    expect((await housesOf(id))[0]?.kind).toBe("family");
  });

  it("the DB rejects an unknown usage", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await expect(
      createFirstHouse(ctx.db, id, {
        name: "X",
        displayName: "Y",
        kind: "empresa",
      }),
    ).rejects.toThrow();
  });
});
