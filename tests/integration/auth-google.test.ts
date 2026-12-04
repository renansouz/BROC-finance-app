import { toNextJsHandler } from "better-auth/next-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/lib/auth";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

const ORIGIN = "http://localhost:3000";
const config = { secret: "s".repeat(32), baseURL: ORIGIN, quiet: true };

function startGoogle(handler: ReturnType<typeof toNextJsHandler>) {
  return handler.POST(
    new Request(`${ORIGIN}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ provider: "google", callbackURL: "/app" }),
    }),
  );
}

describe("login com Google (G1-01)", () => {
  it("com as chaves, manda para o Google com o endereço de retorno certo", async () => {
    const auth = createAuth(ctx.db, {
      ...config,
      google: {
        clientId: "id-falso.apps.googleusercontent.com",
        clientSecret: "segredo-falso",
      },
    });
    const res = await startGoogle(toNextJsHandler(auth));
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const u = new URL(url);
    expect(u.origin).toBe("https://accounts.google.com");
    expect(u.searchParams.get("client_id")).toBe(
      "id-falso.apps.googleusercontent.com",
    );
    expect(u.searchParams.get("redirect_uri")).toBe(
      `${ORIGIN}/api/auth/callback/google`,
    );
    expect(u.searchParams.get("scope")).toContain("email");
    expect(u.searchParams.get("scope")).not.toContain("drive");
    expect(res.headers.getSetCookie().join(";")).toContain("state");
  });

  it("sem as chaves, não existe login com Google", async () => {
    const res = await startGoogle(toNextJsHandler(createAuth(ctx.db, config)));
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
