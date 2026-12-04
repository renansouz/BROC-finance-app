import { describe, expect, it } from "vitest";
import { parseForgotPassword, parseResetPassword } from "@/lib/forms";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("parseForgotPassword", () => {
  it("normaliza o e-mail", () => {
    expect(parseForgotPassword(fd({ email: "  Renan@Example.COM " }))).toEqual({
      ok: true,
      data: { email: "renan@example.com" },
    });
  });
  it("recusa e-mail inválido e mantém o que foi digitado", () => {
    expect(parseForgotPassword(fd({ email: "renan" }))).toEqual({
      ok: false,
      fieldErrors: { email: "email.invalid" },
      values: { email: "renan" },
    });
  });
});

describe("parseResetPassword", () => {
  const token = "a".repeat(24);
  it("aceita senha de 10 a 128 e o token", () => {
    expect(
      parseResetPassword(fd({ token, password: "uma-senha-boa-1" })),
    ).toEqual({
      ok: true,
      data: { token, password: "uma-senha-boa-1" },
    });
  });
  it("senha curta ou longa demais", () => {
    expect(parseResetPassword(fd({ token, password: "curta" }))).toMatchObject({
      ok: false,
      fieldErrors: { password: "password.tooShort" },
    });
    expect(
      parseResetPassword(fd({ token, password: "x".repeat(129) })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { password: "password.tooLong" },
    });
  });
  it("sem token é erro de link, e a senha nunca volta para a tela", () => {
    const r = parseResetPassword(
      fd({ token: "", password: "uma-senha-boa-1" }),
    );
    expect(r).toMatchObject({
      ok: false,
      fieldErrors: { token: "reset.invalid" },
    });
    if (!r.ok) expect(JSON.stringify(r.values)).not.toContain("uma-senha");
  });
});
