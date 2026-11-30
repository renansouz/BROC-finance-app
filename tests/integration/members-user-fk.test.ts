import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers, members, workspaces } from "@/db/schema";
import { createHouse } from "@/domain/households/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FK = "23503";

describe.skipIf(!enabled)(
  "members.user_id aponta para um usuário (F2-09)",
  () => {
    beforeAll(async () => {
      ctx = await resetTestDatabase();
    });

    afterAll(async () => {
      await ctx.pool.end();
    });

    it("membro com usuário que não existe é recusado", async () => {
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

    it("membro com usuário que existe é aceito", async () => {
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

    it("um usuário que pertence a uma casa não pode ser apagado", async () => {
      const user = newId();
      await addAuthUser(ctx.db, user);
      await createHouse(ctx.db, user, { name: "Casa X", displayName: "Eu" });
      await expect(
        ctx.db.delete(authUsers).where(eq(authUsers.id, user)),
      ).rejects.toMatchObject({ cause: { code: FK } });
    });

    it("createHouse com usuário que não existe falha e não deixa casa pela metade", async () => {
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
  },
);
