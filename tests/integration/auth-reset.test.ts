import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/core/auth/auth";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
let auth: ReturnType<typeof createAuth>;
const sent: { email: string; url: string }[] = [];
const OLD = "senha-antiga-bem-longa";
const NEW = "senha-nova-bem-longa-1";

describe("password recovery by email", () => {
  beforeAll(async () => {
    ctx = await resetTestDatabase();
    auth = createAuth(ctx.db, {
      secret: "segredo-so-de-teste-0123456789-abcdefghij",
      quiet: true,
      baseURL: "http://localhost:3000",
      sendResetPassword: async ({ email, url }) => {
        sent.push({ email, url });
      },
    });
    await auth.api.signUpEmail({
      body: { name: "Teste", email: "reset@example.com", password: OLD },
    });
  });
  afterAll(async () => {
    await ctx.pool.end();
  });

  it("requests the link, resets with the token and the old password stops working", async () => {
    await auth.api.requestPasswordReset({
      body: {
        email: "reset@example.com",
        redirectTo: "http://localhost:3000/redefinir-senha",
      },
    });
    expect(sent).toHaveLength(1);
    const token = new URL(sent[0]?.url as string).pathname.split("/").pop();
    expect(token).toBeTruthy();
    await auth.api.resetPassword({
      body: { newPassword: NEW, token: token as string },
    });
    await expect(
      auth.api.signInEmail({
        body: { email: "reset@example.com", password: OLD },
      }),
    ).rejects.toBeDefined();
    const ok = await auth.api.signInEmail({
      body: { email: "reset@example.com", password: NEW },
    });
    expect(ok.user.email).toBe("reset@example.com");
  });

  it("the same token doesn't work twice", async () => {
    const token = new URL(sent[0]?.url as string).pathname.split("/").pop();
    await expect(
      auth.api.resetPassword({
        body: {
          newPassword: "outra-senha-bem-longa-2",
          token: token as string,
        },
      }),
    ).rejects.toBeDefined();
  });

  it("an unknown email reveals nothing and sends nothing", async () => {
    const before = sent.length;
    await auth.api.requestPasswordReset({
      body: {
        email: "ninguem@example.com",
        redirectTo: "http://localhost:3000/redefinir-senha",
      },
    });
    expect(sent.length).toBe(before);
  });

  it("a short new password is rejected", async () => {
    await auth.api.requestPasswordReset({
      body: {
        email: "reset@example.com",
        redirectTo: "http://localhost:3000/redefinir-senha",
      },
    });
    const token = new URL(sent.at(-1)?.url as string).pathname.split("/").pop();
    await expect(
      auth.api.resetPassword({
        body: { newPassword: "curta", token: token as string },
      }),
    ).rejects.toBeDefined();
  });
});
