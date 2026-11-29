import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers } from "@/db/schema";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import { createHouse, listMyHouses } from "@/domain/households/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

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

describe.skipIf(!enabled)("criar a primeira casa (F2-10)", () => {
  let renan: string;
  let nicole: string;
  let rejected: string;
  let first: Awaited<ReturnType<typeof createHouse>>;

  beforeAll(async () => {
    ctx = await resetTestDatabase();
    renan = await newUser("renan@example.com");
    nicole = await newUser("nicole@example.com");
    rejected = await newUser("rejeitado@example.com");
    first = await createHouse(ctx.db, renan, {
      name: "Casa Renan e Nicole",
      displayName: "Renan",
    });
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("a pessoa enxerga a casa criada e é a dona", async () => {
    const houses = await myHouses(renan);
    expect(
      houses.map((h) => [
        h.workspaceId,
        h.name,
        h.role,
        h.memberId,
        h.displayName,
      ]),
    ).toEqual([
      [
        first.workspaceId,
        "Casa Renan e Nicole",
        "owner",
        first.memberId,
        "Renan",
      ],
    ]);
  });

  it("o portador nasce ligado ao membro dono", async () => {
    const holderRows = await withWorkspace(ctx.db, first.workspaceId, (tx) =>
      tx.execute(sql`select id, member_id, name from holders`),
    );
    expect(holderRows.rows).toHaveLength(1);
    expect(holderRows.rows[0]).toMatchObject({
      id: first.holderId,
      member_id: first.memberId,
      name: "Renan",
    });
    const memberRows = await withWorkspace(ctx.db, first.workspaceId, (tx) =>
      tx.execute(sql`select role from members`),
    );
    expect(memberRows.rows).toEqual([{ role: "owner" }]);
  });

  it("a casa nasce com idioma, moeda e fuso do Brasil", async () => {
    const [house] = await myHouses(renan);
    expect(house).toMatchObject({
      locale: "pt-BR",
      currency: "BRL",
      timezone: "America/Sao_Paulo",
    });
  });

  it("outra pessoa não enxerga a casa criada", async () => {
    expect(await myHouses(nicole)).toEqual([]);
  });

  it("a mesma pessoa pode ter duas casas", async () => {
    const user = await newUser("duas@example.com");
    await createHouse(ctx.db, user, {
      name: "Casa Renan e Nicole",
      displayName: "Eu",
    });
    await createHouse(ctx.db, user, { name: "Sítio", displayName: "Eu" });
    const houses = await myHouses(user);
    expect(houses.map((h) => h.name).sort()).toEqual(
      ["Casa Renan e Nicole", "Sítio"].sort(),
    );
    expect(houses.every((h) => h.role === "owner")).toBe(true);
  });

  it("nome vazio é recusado", async () => {
    await expect(
      createHouse(ctx.db, rejected, { name: "   ", displayName: "Renan" }),
    ).rejects.toThrow();
  });

  it("campo desconhecido é recusado: o papel não vem do formulário", async () => {
    await expect(
      createHouse(ctx.db, rejected, {
        name: "Casa",
        displayName: "Renan",
        role: "member",
      }),
    ).rejects.toThrow();
  });

  it("id de usuário que não é UUID é recusado", async () => {
    await expect(
      createHouse(ctx.db, "abc", { name: "Casa", displayName: "Renan" }),
    ).rejects.toThrow();
  });

  it("depois das recusas, nada foi criado", async () => {
    expect(await myHouses(rejected)).toEqual([]);
  });
});
