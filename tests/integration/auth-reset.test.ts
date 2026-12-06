import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/lib/auth";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
let auth: ReturnType<typeof createAuth>;
const sent: { email: string; url: string }[] = [];
const OLD = "senha-antiga-bem-longa";
const NEW = "senha-nova-bem-longa-1";

describe("recuperar a senha por e-mail", () => {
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

  it("pede o link, redefine com o token e a senha antiga deixa de valer", async () => {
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

  it("o mesmo token não vale duas vezes", async () => {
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

  it("e-mail que não existe não revela nada e não envia", async () => {
    const before = sent.length;
    await auth.api.requestPasswordReset({
      body: {
        email: "ninguem@example.com",
        redirectTo: "http://localhost:3000/redefinir-senha",
      },
    });
    expect(sent.length).toBe(before);
  });

  it("senha nova curta é recusada", async () => {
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
