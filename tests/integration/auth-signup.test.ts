import { eq } from "drizzle-orm";
import { validate, version } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/core/auth/auth";
import {
  authAccounts,
  authSessions,
  authUsers,
  members,
  workspaces,
} from "@/core/db/schema";
import { withUser } from "@/core/db/with-user";
import { listMyHouses } from "@/core/households/service";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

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

describe("sign-up and sign-in", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    auth = createAuth(ctx.db, {
      secret: "segredo-so-de-teste-0123456789-abcdefghij",
      quiet: true,
      baseURL: "http://localhost:3000",
    });
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("sign-up creates a UUID v7 user and stores only the password hash", async () => {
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

  it("a repeated email is rejected and doesn't create a second user", async () => {
    await signUp("dupla@example.com");
    await expect(signUp("dupla@example.com")).rejects.toThrow();
    expect(await usersWithEmail("dupla@example.com")).toHaveLength(1);
  });

  it("a password under 10 chars is rejected and creates no user", async () => {
    await expect(signUp("curta@example.com", "curta123")).rejects.toThrow();
    expect(await usersWithEmail("curta@example.com")).toHaveLength(0);
  });

  it("signing in with the right password creates a session with a UUID v7 id", async () => {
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

  it("a wrong password is rejected", async () => {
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

  it("an unknown email is rejected", async () => {
    await expect(
      auth.api.signInEmail({
        body: { email: "ninguem@example.com", password: PASSWORD },
      }),
    ).rejects.toThrow();
  });

  it("after sign-up, the user sees the household they belong to", async () => {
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
