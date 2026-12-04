import { describe, expect, it } from "vitest";
import { resetPasswordEmail, verifyEmailEmail } from "@/lib/emails";

const url =
  "http://localhost:3000/api/auth/reset-password/abc?callbackURL=%2Fredefinir-senha";

describe("textos dos e-mails (pt-BR)", () => {
  it("redefinir senha: assunto, link nas duas versões e validade", () => {
    const m = resetPasswordEmail({ name: "Renan", url });
    expect(m.subject).toBe("Redefinir sua senha do BROC.");
    expect(m.text).toContain(url);
    expect(m.html).toContain(`href="${url.replaceAll("&", "&amp;")}"`);
    expect(m.text).toContain("1 hora");
    expect(m.text).toContain("Se não foi você");
  });
  it("confirmar e-mail", () => {
    const m = verifyEmailEmail({ name: "Renan", url });
    expect(m.subject).toBe("Confirme seu e-mail no BROC.");
    expect(m.text).toContain(url);
  });
  it("o nome vem do usuário e nunca vira HTML", () => {
    const m = resetPasswordEmail({ name: '<img src=x onerror="a()">', url });
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img");
  });
  it("sem imagem de rastreio nem link além do pedido", () => {
    const m = resetPasswordEmail({ name: "R", url });
    expect(m.html).not.toMatch(/<img/i);
    expect((m.html.match(/href="/g) ?? []).length).toBe(1);
  });
});
