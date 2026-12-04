import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers } from "@/db/schema";
import { getUserLocale, setUserLocale } from "@/domain/locale/service";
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

describe("idioma da pessoa", () => {
  it("conta nova começa em pt-BR", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    expect(await getUserLocale(ctx.db, id)).toBe("pt-BR");
  });

  it("troca e lê de volta", async () => {
    const id = newId();
    await addAuthUser(ctx.db, id);
    await setUserLocale(ctx.db, id, "en");
    expect(await getUserLocale(ctx.db, id)).toBe("en");
    await setUserLocale(ctx.db, id, "pt-BR");
    expect(await getUserLocale(ctx.db, id)).toBe("pt-BR");
  });

  it("troca só a pessoa certa", async () => {
    const a = newId();
    const b = newId();
    await addAuthUser(ctx.db, a);
    await addAuthUser(ctx.db, b);
    await setUserLocale(ctx.db, a, "en");
    expect(await getUserLocale(ctx.db, b)).toBe("pt-BR");
  });

  it("pessoa que não existe volta pt-BR", async () => {
    expect(await getUserLocale(ctx.db, newId())).toBe("pt-BR");
  });

  it("o banco recusa idioma que não existe", async () => {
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
