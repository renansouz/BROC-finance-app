import { describe, expect, it } from "vitest";
import { parseAuthEnv } from "@/lib/auth-config";

const ok = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("parseAuthEnv", () => {
  it("aceita segredo de 32 caracteres e URL válida", () => {
    expect(parseAuthEnv(ok)).toEqual({
      secret: ok.BETTER_AUTH_SECRET,
      baseURL: "http://localhost:3000",
    });
  });

  it("tira a barra final da URL", () => {
    expect(
      parseAuthEnv({ ...ok, BETTER_AUTH_URL: "http://localhost:3000/" })
        .baseURL,
    ).toBe("http://localhost:3000");
  });

  it("recusa segredo com menos de 32 caracteres", () => {
    expect(() =>
      parseAuthEnv({ ...ok, BETTER_AUTH_SECRET: "x".repeat(31) }),
    ).toThrow();
  });

  it("recusa a falta do segredo", () => {
    expect(() =>
      parseAuthEnv({ BETTER_AUTH_URL: ok.BETTER_AUTH_URL }),
    ).toThrow();
  });

  it("recusa URL inválida", () => {
    expect(() =>
      parseAuthEnv({ ...ok, BETTER_AUTH_URL: "isto-nao-e-url" }),
    ).toThrow();
  });

  it("e-mail só liga com a chave e o remetente juntos", () => {
    expect(parseAuthEnv(ok).mail).toBeUndefined();
    expect(
      parseAuthEnv({
        ...ok,
        RESEND_API_KEY: "re_x",
        MAIL_FROM: "BROC <a@b.com>",
      }).mail,
    ).toEqual({ apiKey: "re_x", from: "BROC <a@b.com>" });
    expect(() => parseAuthEnv({ ...ok, RESEND_API_KEY: "re_x" })).toThrow();
    expect(() => parseAuthEnv({ ...ok, MAIL_FROM: "a@b.com" })).toThrow();
  });
});
