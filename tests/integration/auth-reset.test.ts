import { toNextJsHandler } from "better-auth/next-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "@/lib/auth";
import type { Mail } from "@/lib/mailer";
import { resetTestDatabase } from "./helpers/test-db";

type Ctx = Awaited<ReturnType<typeof resetTestDatabase>>;
let ctx: Ctx;
let handler: ReturnType<typeof toNextJsHandler>;
let sent: Mail[] = [];
let failMail = false;

const ORIGIN = "http://localhost:3000";
const OLD = "senha-antiga-de-teste";
const NEW = "senha-nova-de-teste-1";

beforeAll(async () => {
  ctx = await resetTestDatabase();
  handler = toNextJsHandler(
    createAuth(ctx.db, {
      secret: "segredo-so-de-teste-0123456789-abcdefghij",
      quiet: true,
      baseURL: ORIGIN,
      mailer: async (m) => {
        if (failMail) throw new Error("resend_http_500");
        sent.push(m);
      },
    }),
  );
});
afterAll(async () => {
  await ctx.pool.end();
});

const post = (path: string, body: unknown, cookie?: string) =>
  handler.POST(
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
const get = (path: string, cookie?: string) =>
  handler.GET(
    new Request(`${ORIGIN}/api/auth${path}`, {
      headers: cookie ? { cookie } : {},
      redirect: "manual",
    }),
  );
const cookieOf = (res: Response) =>
  (
    res.headers.getSetCookie().find((c) => c.includes("session_token")) ?? ""
  ).split(";")[0];

async function signUp(email: string) {
  sent = [];
  const res = await post("/sign-up/email", {
    name: "Teste",
    email,
    password: OLD,
  });
  expect(res.status).toBe(200);
  return cookieOf(res);
}
async function requestReset(email: string) {
  sent = [];
  return post("/request-password-reset", {
    email,
    redirectTo: "/redefinir-senha",
  });
}
// Do e-mail enviado até o token que a página /redefinir-senha receberia.
async function tokenFromMail(mail: Mail) {
  const link =
    /https?:\/\/\S+\/reset-password\/[^\s"<]+/.exec(mail.text)?.[0] ?? "";
  const res = await get(
    new URL(link).pathname.replace("/api/auth", "") + new URL(link).search,
  );
  const to = res.headers.get("location") ?? "";
  return new URL(to, ORIGIN).searchParams.get("token") ?? "";
}

describe("esqueci a senha (G1-02)", () => {
  it("manda um e-mail em português para a pessoa, com o link", async () => {
    await signUp("reset1@example.com");
    const res = await requestReset("reset1@example.com");
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("reset1@example.com");
    expect(sent[0]?.subject).toBe("Redefinir sua senha do BROC.");
    expect(sent[0]?.text).toContain("/api/auth/reset-password/");
  });

  it("e-mail que não existe: mesma resposta e nenhum e-mail", async () => {
    await signUp("existe@example.com");
    const real = await requestReset("existe@example.com");
    const realBody = await real.text();
    const fake = await requestReset("nao-existe@example.com");
    expect(sent).toHaveLength(0);
    expect(fake.status).toBe(real.status);
    expect(await fake.text()).toBe(realBody);
  });

  it("falha no envio não muda a resposta (não revela que a conta existe)", async () => {
    await signUp("falha@example.com");
    const ok = await (await requestReset("nao-existe2@example.com")).text();
    failMail = true;
    try {
      const res = await requestReset("falha@example.com");
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(ok);
    } finally {
      failMail = false;
    }
  });

  it("o link troca a senha: a nova entra, a antiga não", async () => {
    await signUp("troca@example.com");
    await requestReset("troca@example.com");
    const token = await tokenFromMail(sent[0] as Mail);
    expect(token.length).toBeGreaterThan(10);
    const done = await post("/reset-password", { newPassword: NEW, token });
    expect(done.status).toBe(200);
    expect(
      (
        await post("/sign-in/email", {
          email: "troca@example.com",
          password: NEW,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post("/sign-in/email", {
          email: "troca@example.com",
          password: OLD,
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);
  });

  it("o link só vale uma vez", async () => {
    await signUp("uma@example.com");
    await requestReset("uma@example.com");
    const token = await tokenFromMail(sent[0] as Mail);
    expect(
      (await post("/reset-password", { newPassword: NEW, token })).status,
    ).toBe(200);
    expect(
      (
        await post("/reset-password", {
          newPassword: "outra-senha-longa-2",
          token,
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);
  });

  it("token inventado e senha curta são recusados", async () => {
    expect(
      (await post("/reset-password", { newPassword: NEW, token: "inventado" }))
        .status,
    ).toBeGreaterThanOrEqual(400);
    await signUp("curta@example.com");
    await requestReset("curta@example.com");
    const token = await tokenFromMail(sent[0] as Mail);
    expect(
      (await post("/reset-password", { newPassword: "curta", token })).status,
    ).toBeGreaterThanOrEqual(400);
    expect(
      (await post("/reset-password", { newPassword: NEW, token })).status,
    ).toBe(200);
  });

  it("depois de trocar a senha, as sessões antigas deixam de valer", async () => {
    const cookie = await signUp("sessoes@example.com");
    expect(
      (
        (await (await get("/get-session", cookie)).json()) as {
          user?: unknown;
        } | null
      )?.user,
    ).toBeDefined();
    await requestReset("sessoes@example.com");
    const token = await tokenFromMail(sent[0] as Mail);
    await post("/reset-password", { newPassword: NEW, token });
    expect(await (await get("/get-session", cookie)).json()).toBeNull();
  });
});

describe("confirmar e-mail (G1-02)", () => {
  it("o cadastro manda o e-mail de confirmação, mas não trava o login", async () => {
    const cookie = await signUp("confirma@example.com");
    expect(cookie).not.toBe("");
    expect(sent.some((m) => m.subject === "Confirme seu e-mail no BROC.")).toBe(
      true,
    );
    expect(
      (
        await post("/sign-in/email", {
          email: "confirma@example.com",
          password: OLD,
        })
      ).status,
    ).toBe(200);
  });

  it("o link confirma o e-mail", async () => {
    const cookie = await signUp("confirma2@example.com");
    const mail = sent.find((m) => m.subject.startsWith("Confirme")) as Mail;
    const link =
      /https?:\/\/\S+\/verify-email\?[^\s"<]+/.exec(mail.text)?.[0] ?? "";
    const u = new URL(link);
    const res = await get(
      u.pathname.replace("/api/auth", "") + u.search,
      cookie,
    );
    expect(res.status).toBeLessThan(400);
    const session = (await (await get("/get-session", cookie)).json()) as {
      user: { emailVerified: boolean };
    };
    expect(session.user.emailVerified).toBe(true);
  });
});
