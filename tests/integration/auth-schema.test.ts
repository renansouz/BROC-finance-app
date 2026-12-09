import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authAccounts, authSessions, authUsers } from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import { newId } from "@/lib/ids";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;

const FORBIDDEN = "42501";
const UNIQUE = "23505";
const AUTH_TABLES = ["user", "session", "account", "verification"];

async function newUser(email: string) {
  const id = newId();
  await ctx.db.insert(authUsers).values({ id, name: "Teste", email: email });
  return id;
}

describe("auth schema", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("the auth schema has the 4 tables and none of them in public", async () => {
    const inAuth = await ctx.db.execute(
      sql`select tablename from pg_tables where schemaname = 'auth' order by tablename`,
    );
    expect(inAuth.rows.map((r) => r.tablename)).toEqual([
      "account",
      "session",
      "user",
      "verification",
    ]);
    const inPublic = await ctx.db.execute(
      sql`select count(*)::int as n from pg_tables where schemaname = 'public' and tablename in ('user', 'session', 'account', 'verification')`,
    );
    expect(inPublic.rows[0]).toMatchObject({ n: 0 });
  });

  it.each(AUTH_TABLES)(
    "the broc_app role can't read auth.%s",
    async (table) => {
      await expect(
        withWorkspace(ctx.db, newId(), (tx) =>
          tx.execute(sql.raw(`select 1 from auth."${table}"`)),
        ),
      ).rejects.toMatchObject({ cause: { code: FORBIDDEN } });
    },
  );

  it("a duplicate email is rejected", async () => {
    await newUser("dupla@example.com");
    await expect(newUser("dupla@example.com")).rejects.toMatchObject({
      cause: { code: UNIQUE },
    });
  });

  it("deleting the user deletes their sessions and accounts", async () => {
    const uid = await newUser("apagar@example.com");
    await ctx.db.insert(authSessions).values({
      id: newId(),
      userId: uid,
      token: newId(),
      expiresAt: new Date(Date.now() + 3600_000),
    });
    await ctx.db.insert(authAccounts).values({
      id: newId(),
      userId: uid,
      accountId: uid,
      providerId: "credential",
      password: "hash-de-teste",
    });
    await ctx.db.delete(authUsers).where(eq(authUsers.id, uid));
    const sessions = await ctx.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.userId, uid));
    const accounts = await ctx.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, uid));
    expect(sessions).toHaveLength(0);
    expect(accounts).toHaveLength(0);
  });
});
