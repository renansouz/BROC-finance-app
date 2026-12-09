import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listPeople,
  renameMember,
} from "@/core/households/service";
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
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const people = () =>
    withWorkspace(ctx.db, workspaceId, (tx) => listPeople(tx));
  const [leo] = (await people()).filter((p) => p.displayName === "Leo");
  return { workspaceId, memberId: leo?.memberId as string, people };
}

describe("rename your own profile", () => {
  it("changes only the person's own name", async () => {
    const h = await house();
    await renameMember(
      ctx.db,
      { workspaceId: h.workspaceId, memberId: h.memberId },
      "Leo Silva",
    );
    expect((await h.people()).map((p) => p.displayName).sort()).toEqual([
      "Ana",
      "Leo Silva",
    ]);
  });
  it("trims spaces and rejects an empty or too long name", async () => {
    const h = await house();
    const actor = { workspaceId: h.workspaceId, memberId: h.memberId };
    await renameMember(ctx.db, actor, "  Leo  ");
    expect((await h.people()).some((p) => p.displayName === "Leo")).toBe(true);
    await expect(renameMember(ctx.db, actor, "   ")).rejects.toBeDefined();
    await expect(
      renameMember(ctx.db, actor, "x".repeat(61)),
    ).rejects.toBeDefined();
  });
  it("doesn't rename people from another household", async () => {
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
