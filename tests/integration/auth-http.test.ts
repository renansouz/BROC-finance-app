import { toNextJsHandler } from "better-auth/next-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/core/auth/auth";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
let handler: ReturnType<typeof toNextJsHandler>;

const ORIGIN = "http://localhost:3000";
const PASSWORD = "uma-senha-longa-de-teste";

function post(path: string, body: unknown, cookie?: string) {
  return handler.POST(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function getSession(cookie?: string) {
  return handler.GET(
    new Request(`${ORIGIN}/api/auth/get-session`, {
      headers: cookie ? { cookie } : {},
    }),
  );
}

function sessionCookie(res: Response): string | undefined {
  return res.headers.getSetCookie().find((c) => c.includes("session_token"));
}

function signUp(email: string, password = PASSWORD) {
  return post("/sign-up/email", { name: "Teste", email, password });
}

describe("/api/auth route with cookie", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    const auth = createAuth(ctx.db, {
      secret: "segredo-so-de-teste-0123456789-abcdefghij",
      quiet: true,
      baseURL: ORIGIN,
    });
    handler = toNextJsHandler(auth);
  });

  afterAll(async () => {
    await ctx.pool.end();
  });

  it("sign-up returns 200 and a secure session cookie", async () => {
    const res = await signUp("cookie@example.com");
    expect(res.status).toBe(200);
    const cookie = sessionCookie(res);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("with the cookie, get-session returns the user", async () => {
    const res = await signUp("sessao@example.com");
    const cookie = (sessionCookie(res) ?? "").split(";")[0];
    const session = await (await getSession(cookie)).json();
    expect(session?.user?.email).toBe("sessao@example.com");
  });

  it("without the cookie, get-session returns nobody", async () => {
    const session = await (await getSession()).json();
    expect(session).toBeNull();
  });

  it("a short password returns 4xx and no cookie", async () => {
    const res = await signUp("curta@example.com", "curta123");
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("a wrong password on sign-in returns 4xx and no cookie", async () => {
    await signUp("errada@example.com");
    const res = await post("/sign-in/email", {
      email: "errada@example.com",
      password: "senha-completamente-errada",
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("after signing out, the old session stops working", async () => {
    const res = await signUp("sair@example.com");
    const cookie = (sessionCookie(res) ?? "").split(";")[0];
    expect((await post("/sign-out", {}, cookie)).status).toBe(200);
    const session = await (await getSession(cookie)).json();
    expect(session).toBeNull();
  });
});
