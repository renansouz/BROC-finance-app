import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listPeople,
  renameMember,
} from "@/domain/households/service";
import { newId } from "@/lib/ids";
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
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const people = () =>
    withWorkspace(ctx.db, workspaceId, (tx) => listPeople(tx));
  const [renan] = (await people()).filter((p) => p.displayName === "Renan");
  return { workspaceId, memberId: renan?.memberId as string, people };
}

describe("renomear o próprio perfil", () => {
  it("troca só o nome da própria pessoa", async () => {
    const h = await house();
    await renameMember(
      ctx.db,
      { workspaceId: h.workspaceId, memberId: h.memberId },
      "Renan Silva",
    );
    expect((await h.people()).map((p) => p.displayName).sort()).toEqual([
      "Nicole",
      "Renan Silva",
    ]);
  });
  it("apara espaços e recusa nome vazio ou longo demais", async () => {
    const h = await house();
    const actor = { workspaceId: h.workspaceId, memberId: h.memberId };
    await renameMember(ctx.db, actor, "  Renan  ");
    expect((await h.people()).some((p) => p.displayName === "Renan")).toBe(
      true,
    );
    await expect(renameMember(ctx.db, actor, "   ")).rejects.toBeDefined();
    await expect(
      renameMember(ctx.db, actor, "x".repeat(61)),
    ).rejects.toBeDefined();
  });
  it("não renomeia gente de outra casa", async () => {
    const a = await house();
    const b = await house();
    await renameMember(
      ctx.db,
      { workspaceId: b.workspaceId, memberId: a.memberId },
      "Invasor",
    );
    expect((await a.people()).some((p) => p.displayName === "Invasor")).toBe(
      false,
    );
    expect((await b.people()).some((p) => p.displayName === "Invasor")).toBe(
      false,
    );
  });
});
