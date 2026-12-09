import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers } from "@/core/db/schema";
import { getUserLocale, setUserLocale } from "@/core/locale/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

describe("user locale", () => {
  it("a new account starts in pt-BR", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    expect(await getUserLocale(ctx.db, id)).toBe("pt-BR");
  });

  it("changes and reads back", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await setUserLocale(ctx.db, id, "en");
    expect(await getUserLocale(ctx.db, id)).toBe("en");
    await setUserLocale(ctx.db, id, "pt-BR");
    expect(await getUserLocale(ctx.db, id)).toBe("pt-BR");
  });

  it("changes only the right person", async () => {
    const a = newId();
    const b = newId();
    await addAuthUser(ctx.db, a);
    await addAuthUser(ctx.db, b);
    await setUserLocale(ctx.db, a, "en");
    expect(await getUserLocale(ctx.db, b)).toBe("pt-BR");
  });

  it("an unknown person gets pt-BR", async () => {
    expect(await getUserLocale(ctx.db, newId())).toBe("pt-BR");
  });

  it("the DB rejects an unknown locale", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await expect(
      ctx.db
        .update(authUsers)
        .set({ locale: "fr" })
        .where(eq(authUsers.id, id)),
    ).rejects.toThrow();
  });
});
