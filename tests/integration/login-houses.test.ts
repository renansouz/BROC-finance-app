import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers, financialAccounts, members, workspaces } from "@/db/schema";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import { listMyHouses } from "@/domain/households/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FORBIDDEN = "42501";

const renan = newId();
const nicole = newId();
const stranger = newId();
const houseA = newId();
const houseB = newId();
const houseGone = newId();
const renanInA = newId();
const renanInB = newId();

describe.skipIf(!enabled)("casas da pessoa no login (F2-10)", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    const db = ctx.db;
    await db.insert(authUsers).values([
      { id: renan, name: "Renan", email: "renan@example.com" },
      { id: nicole, name: "Nicole", email: "nicole@example.com" },
      { id: stranger, name: "Estranho", email: "estranho@example.com" },
    ]);
    await db.insert(workspaces).values([
      { id: houseA, name: "Casa A" },
      { id: houseB, name: "Casa B" },
      { id: houseGone, name: "Casa apagada", deletedAt: new Date() },
    ]);
    await db.insert(members).values([
      {
        id: renanInA,
        workspaceId: houseA,
        userId: renan,
        role: "owner",
        displayName: "Renan",
      },
      {
        id: renanInB,
        workspaceId: houseB,
        userId: renan,
        role: "member",
        displayName: "Renan",
      },
      {
        id: newId(),
        workspaceId: houseGone,
        userId: renan,
        role: "owner",
        displayName: "Renan",
      },
      {
        id: newId(),
        workspaceId: houseA,
        userId: nicole,
        role: "member",
        displayName: "Nicole",
      },
      {
        id: newId(),
        workspaceId: houseB,
        userId: nicole,
        role: "member",
        displayName: "Nicole",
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

  it("devolve as casas ativas da pessoa, com o papel dela em cada uma", async () => {
    const houses = await withUser(ctx.db, renan, (tx) => listMyHouses(tx));
    expect(houses.map((h) => [h.name, h.role, h.memberId])).toEqual([
      ["Casa A", "owner", renanInA],
      ["Casa B", "member", renanInB],
    ]);
  });

  it("vínculo apagado não aparece", async () => {
    const houses = await withUser(ctx.db, nicole, (tx) => listMyHouses(tx));
    expect(houses.map((h) => h.name)).toEqual(["Casa A"]);
  });

  it("quem não tem casa recebe lista vazia", async () => {
    const houses = await withUser(ctx.db, stranger, (tx) => listMyHouses(tx));
    expect(houses).toEqual([]);
  });

  it("sem usuário definido, nada aparece", async () => {
    const houses = await withWorkspace(ctx.db, newId(), (tx) =>
      listMyHouses(tx),
    );
    expect(houses).toEqual([]);
  });

  it("a pessoa só vê as próprias linhas de membro, nunca as dos outros", async () => {
    const res = await withUser(ctx.db, renan, (tx) =>
      tx.execute(
        sql`select count(*)::int as n from members where user_id <> ${renan}::uuid`,
      ),
    );
    expect(res.rows[0]).toMatchObject({ n: 0 });
  });

  it("a chave do login não abre dados da casa", async () => {
    const res = await withUser(ctx.db, renan, (tx) =>
      tx.execute(sql`select count(*)::int as n from financial_accounts`),
    );
    expect(res.rows[0]).toMatchObject({ n: 0 });
  });

  it("a chave do login não escreve em members", async () => {
    await expect(
      withUser(ctx.db, renan, (tx) =>
        tx.execute(
          sql`insert into members (id, workspace_id, user_id, role, display_name) values (${newId()}::uuid, ${houseA}::uuid, ${renan}::uuid, 'owner', 'Invasor')`,
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
  });

  it("a chave do login não altera a casa", async () => {
    const res = await withUser(ctx.db, renan, (tx) =>
      tx.execute(sql`update workspaces set name = 'Trocada' returning id`),
    );
    expect(res.rows).toHaveLength(0);
  });

  it("o id do usuário precisa ser UUID", async () => {
    await expect(withUser(ctx.db, "abc", async () => 1)).rejects.toThrow(
      RangeError,
    );
  });
});
