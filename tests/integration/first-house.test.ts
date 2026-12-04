import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withUser } from "@/db/with-user";
import { createFirstHouse, listMyHouses } from "@/domain/households/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

const run = process.env.BROC_DB_TESTS === "1";

describe.skipIf(!run)(
  "createFirstHouse (cadastro: uma casa só, mesmo com clique duplo)",
  () => {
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

    it("cria a primeira casa", async () => {
      const r = await createFirstHouse(ctx.db, userId, {
        name: "Nossa casa",
        displayName: "Renan",
      });
      expect(r.created).toBe(true);
    });

    it("na segunda chamada devolve a mesma casa e não cria outra", async () => {
      const a = await createFirstHouse(ctx.db, userId, {
        name: "Casa A",
        displayName: "Renan",
      });
      const b = await createFirstHouse(ctx.db, userId, {
        name: "Casa B",
        displayName: "Renan",
      });
      expect(b).toEqual({ workspaceId: a.workspaceId, created: false });
      expect(await housesOf(userId)).toHaveLength(1);
    });

    it("duas chamadas ao mesmo tempo criam uma casa só", async () => {
      const [a, b] = await Promise.all([
        createFirstHouse(ctx.db, userId, {
          name: "Paralela",
          displayName: "Renan",
        }),
        createFirstHouse(ctx.db, userId, {
          name: "Paralela",
          displayName: "Renan",
        }),
      ]);
      expect(a.workspaceId).toBe(b.workspaceId);
      expect([a.created, b.created].sort()).toEqual([false, true]);
      expect(await housesOf(userId)).toHaveLength(1);
    });
  },
);

describe.skipIf(!run)("uso individual ou em família (S-71)", () => {
  let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  });
  afterAll(async () => {
    await ctx.pool.end();
  });

  const housesOf = (id: string) =>
    withUser(ctx.db, id, (tx) => listMyHouses(tx));

  it("guarda o uso escolhido e devolve na lista", async () => {
    const solo = newId();
    const familia = newId();
    await addAuthUser(ctx.db, solo);
    await addAuthUser(ctx.db, familia);
    await createFirstHouse(ctx.db, solo, {
      name: "Renan",
      displayName: "Renan",
      kind: "individual",
    });
    await createFirstHouse(ctx.db, familia, {
      name: "Família Silva",
      displayName: "Nicole",
      kind: "family",
    });
    expect((await housesOf(solo)).map((h) => h.kind)).toEqual(["individual"]);
    expect((await housesOf(familia)).map((h) => h.kind)).toEqual(["family"]);
  });

  it("sem escolha, vale família (o produto promete casal)", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await createFirstHouse(ctx.db, id, { name: "Casa", displayName: "Renan" });
    expect((await housesOf(id))[0]?.kind).toBe("family");
  });

  it("o banco recusa um uso que não existe", async () => {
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
