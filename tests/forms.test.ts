import { describe, expect, it } from "vitest";
import { parseHouse, parseSignIn, parseSignUp, safeNext } from "@/lib/forms";

const form = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};

describe("parseSignUp", () => {
  it("aceita dados válidos e normaliza o e-mail", () => {
    const r = parseSignUp(
      form({
        name: "  Renan ",
        email: " Renan@Example.COM ",
        password: "senha-forte-1",
      }),
    );
    expect(r).toEqual({
      ok: true,
      data: {
        name: "Renan",
        email: "renan@example.com",
        password: "senha-forte-1",
      },
    });
  });

  it("aponta cada campo errado com a mensagem em português", () => {
    const r = parseSignUp(
      form({ name: " ", email: "sem-arroba", password: "curta" }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors).toEqual({
      name: "Diga como quer ser chamado.",
      email: "Escreva um e-mail válido.",
      password: "A senha precisa ter pelo menos 10 caracteres.",
    });
    expect(r.values).toEqual({ name: " ", email: "sem-arroba" });
  });

  it("nunca devolve a senha nos valores para refazer o formulário", () => {
    const r = parseSignUp(form({ name: "", email: "", password: "x" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.values).not.toHaveProperty("password");
  });

  it("recusa senha acima de 128 caracteres", () => {
    const r = parseSignUp(
      form({ name: "A", email: "a@b.co", password: "x".repeat(129) }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.password).toBe(
      "A senha pode ter no máximo 128 caracteres.",
    );
  });

  it("trata campo ausente como vazio", () => {
    const r = parseSignUp(new FormData());
    expect(r.ok).toBe(false);
  });
});

describe("parseSignIn", () => {
  it("aceita e-mail e qualquer senha não vazia", () => {
    expect(parseSignIn(form({ email: "a@b.co", password: "x" }))).toEqual({
      ok: true,
      data: { email: "a@b.co", password: "x" },
    });
  });

  it("pede a senha quando vazia", () => {
    const r = parseSignIn(form({ email: "a@b.co", password: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors).toEqual({ password: "Digite a sua senha." });
  });
});

describe("parseHouse", () => {
  it("apara o nome", () => {
    expect(parseHouse(form({ name: "  Nossa casa " }))).toEqual({
      ok: true,
      data: { name: "Nossa casa" },
    });
  });

  it("recusa vazio e acima de 80", () => {
    const vazio = parseHouse(form({ name: "  " }));
    const longo = parseHouse(form({ name: "a".repeat(81) }));
    expect(vazio.ok || longo.ok).toBe(false);
    if (vazio.ok || longo.ok) return;
    expect(vazio.fieldErrors.name).toBe("Dê um nome para a casa.");
    expect(longo.fieldErrors.name).toBe("Use até 80 caracteres.");
  });
});

describe("safeNext (evita redirecionar para fora do app)", () => {
  it.each([
    ["/app", "/app"],
    ["/app/gastos?mes=2026-12", "/app/gastos?mes=2026-12"],
  ])("aceita %s", (input, out) => {
    expect(safeNext(input)).toBe(out);
  });

  it.each([
    [null],
    [""],
    ["https://golpe.com"],
    ["//golpe.com/app"],
    ["/\\golpe.com"],
    ["/entrar"],
    ["/application"],
    ["javascript:alert(1)"],
  ])("recusa %s e volta para /app", (input) => {
    expect(safeNext(input)).toBe("/app");
  });
});
