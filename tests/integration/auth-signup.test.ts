import { eq } from "drizzle-orm";
import { validate, version } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authAccounts,
  authSessions,
  authUsers,
  members,
  workspaces,
} from "@/db/schema";
import { withUser } from "@/db/with-user";
import { listMyHouses } from "@/domain/households/service";
import { createAuth } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

const enabled = process.env.BROC_DB_TESTS === "1";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
let auth: ReturnType<typeof createAuth>;

const PASSWORD = "uma-senha-longa-de-teste";

function signUp(email: string, password = PASSWORD) {
  return auth.api.signUpEmail({
    body: { name: "Teste", email, password },
  });
}

async function usersWithEmail(email: string) {
  return ctx.db.select().from(authUsers).where(eq(authUsers.email, email));
}

describe.skipIf(!enabled)("cadastro e login (F2-10)", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    auth = createAuth(ctx.db, {
      secret: "segredo-so-de-teste-0123456789-abcdefghij",
      baseURL: "http://localhost:3000",
    });
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("o cadastro cria usuário com UUID v7 e guarda só o hash da senha", async () => {
    const res = await signUp("a@example.com");
    expect(validate(res.user.id)).toBe(true);
    expect(version(res.user.id)).toBe(7);
    const [account] = await ctx.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, res.user.id));
    expect(account?.providerId).toBe("credential");
    expect(version(account?.id ?? "")).toBe(7);
    expect(account?.password).toBeTruthy();
    expect(account?.password).not.toContain(PASSWORD);
  });

  it("e-mail repetido é recusado e não cria um segundo usuário", async () => {
    await signUp("dupla@example.com");
    await expect(signUp("dupla@example.com")).rejects.toThrow();
    expect(await usersWithEmail("dupla@example.com")).toHaveLength(1);
  });

  it("senha com menos de 10 caracteres é recusada e não cria usuário", async () => {
    await expect(signUp("curta@example.com", "curta123")).rejects.toThrow();
    expect(await usersWithEmail("curta@example.com")).toHaveLength(0);
  });

  it("o login com a senha certa cria uma sessão com id UUID v7", async () => {
    await signUp("login@example.com");
    const res = await auth.api.signInEmail({
      body: { email: "login@example.com", password: PASSWORD },
    });
    expect(res.user.email).toBe("login@example.com");
    const [session] = await ctx.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.token, res.token));
    expect(session?.userId).toBe(res.user.id);
    expect(version(session?.id ?? "")).toBe(7);
  });

  it("senha errada é recusada", async () => {
    await signUp("errada@example.com");
    await expect(
      auth.api.signInEmail({
        body: {
          email: "errada@example.com",
          password: "senha-completamente-errada",
        },
      }),
    ).rejects.toThrow();
  });

  it("e-mail que não existe é recusado", async () => {
    await expect(
      auth.api.signInEmail({
        body: { email: "ninguem@example.com", password: PASSWORD },
      }),
    ).rejects.toThrow();
  });

  it("depois do cadastro, o usuário enxerga a casa em que tem vínculo", async () => {
    const res = await signUp("casa@example.com");
    const ws = newId();
    await ctx.db.insert(workspaces).values({ id: ws, name: "Casa do teste" });
    await ctx.db.insert(members).values({
      id: newId(),
      workspaceId: ws,
      userId: res.user.id,
      role: "owner",
      displayName: "Teste",
    });
    const houses = await withUser(ctx.db, res.user.id, (tx) =>
      listMyHouses(tx),
    );
    expect(houses.map((h) => [h.name, h.role])).toEqual([
      ["Casa do teste", "owner"],
    ]);
  });
});
