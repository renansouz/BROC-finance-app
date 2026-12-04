import { describe, expect, it } from "vitest";
import { parseMailEnv } from "@/lib/mail-config";
import { createResendMailer } from "@/lib/mailer";

describe("configuração do e-mail (G1-02)", () => {
  it("sem chave, o e-mail fica desligado", () => {
    expect(parseMailEnv({}).resendApiKey).toBeUndefined();
    expect(parseMailEnv({ RESEND_API_KEY: "  " }).resendApiKey).toBeUndefined();
  });
  it("com chave, liga, e o remetente padrão é o de teste do Resend", () => {
    expect(parseMailEnv({ RESEND_API_KEY: " re_abc " })).toEqual({
      resendApiKey: "re_abc",
      from: "BROC. <onboarding@resend.dev>",
    });
  });
  it("EMAIL_FROM troca o remetente", () => {
    expect(
      parseMailEnv({
        RESEND_API_KEY: "re_abc",
        EMAIL_FROM: "BROC. <oi@broc.app>",
      }).from,
    ).toBe("BROC. <oi@broc.app>");
  });
});

describe("envio pelo Resend", () => {
  const mail = {
    to: "a@example.com",
    subject: "Oi",
    html: "<p>oi</p>",
    text: "oi",
  };

  it("faz um POST com a chave, o remetente e o conteúdo", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const send = createResendMailer({
      apiKey: "re_chave",
      from: "BROC. <x@y.z>",
      fetch: async (url, init) => {
        seen = { url: String(url), init: init ?? {} };
        return new Response(JSON.stringify({ id: "1" }), { status: 200 });
      },
    });
    await send(mail);
    expect(seen?.url).toBe("https://api.resend.com/emails");
    expect(seen?.init.method).toBe("POST");
    expect(
      ((seen?.init.headers ?? {}) as Record<string, string>).authorization,
    ).toBe("Bearer re_chave");
    expect(JSON.parse(String(seen?.init.body))).toEqual({
      from: "BROC. <x@y.z>",
      to: ["a@example.com"],
      subject: "Oi",
      html: "<p>oi</p>",
      text: "oi",
    });
  });

  it("erro do Resend vira erro nosso, sem a chave nem o e-mail na mensagem", async () => {
    const send = createResendMailer({
      apiKey: "re_segredo",
      from: "x",
      fetch: async () => new Response('{"message":"nope"}', { status: 403 }),
    });
    const err = await send(mail).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("resend_http_403");
    expect((err as Error).message).not.toContain("re_segredo");
    expect((err as Error).message).not.toContain("a@example.com");
  });

  it("falha de rede também vira erro curto", async () => {
    const send = createResendMailer({
      apiKey: "k",
      from: "x",
      fetch: async () => {
        throw new TypeError("fetch failed https://api.resend.com?key=k");
      },
    });
    expect(((await send(mail).catch((e: Error) => e)) as Error).message).toBe(
      "resend_network",
    );
  });
});
