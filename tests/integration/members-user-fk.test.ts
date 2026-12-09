import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers, members, workspaces } from "@/core/db/schema";
import { createHouse } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FK = "23503";

describe("members.user_id points to a user", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("a member with an unknown user is rejected", async () => {
    const ws = newId();
    await ctx.db.insert(workspaces).values({ id: ws, name: "Casa" });
    await expect(
      ctx.db.insert(members).values({
        id: newId(),
        workspaceId: ws,
        userId: newId(),
        role: "owner",
        displayName: "Fantasma",
      }),
    ).rejects.toMatchObject({ cause: { code: FK } });
  });

  it("a member with an existing user is accepted", async () => {
    const ws = newId();
    const user = newId();
    await addAuthUser(ctx.db, user);
    await ctx.db.insert(workspaces).values({ id: ws, name: "Casa viva" });
    await ctx.db.insert(members).values({
      id: newId(),
      workspaceId: ws,
      userId: user,
      role: "owner",
      displayName: "Real",
    });
    const rows = await ctx.db
      .select()
      .from(members)
      .where(eq(members.userId, user));
    expect(rows).toHaveLength(1);
  });

  it("a user that belongs to a household can't be deleted", async () => {
    const user = newId();
    await addAuthUser(ctx.db, user);
    await createHouse(ctx.db, user, { name: "Casa X", displayName: "Eu" });
    await expect(
      ctx.db.delete(authUsers).where(eq(authUsers.id, user)),
    ).rejects.toMatchObject({ cause: { code: FK } });
  });

  it("createHouse with an unknown user fails and leaves no half-made household", async () => {
    await expect(
      createHouse(ctx.db, newId(), {
        name: "Casa Fantasma",
        displayName: "Eu",
      }),
    ).rejects.toMatchObject({ cause: { code: FK } });
    const rows = await ctx.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.name, "Casa Fantasma"));
    expect(rows).toHaveLength(0);
  });
});
