import { describe, expect, it } from "vitest";
import { ptBR } from "@/i18n/messages/pt-BR";
import { parseSignIn, parseSignUp, parseStart, safeNext } from "@/lib/forms";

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
      name: "name.required",
      email: "email.invalid",
      password: "password.tooShort",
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
    expect(r.fieldErrors.password).toBe("password.tooLong");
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
    expect(r.fieldErrors).toEqual({ password: "password.required" });
  });
});

describe("parseStart (sozinho ou em família)", () => {
  it("sozinho não pede nome", () => {
    expect(parseStart(form({ kind: "individual", name: "" }))).toEqual({
      ok: true,
      data: { kind: "individual" },
    });
  });

  it("família apara o nome", () => {
    expect(
      parseStart(form({ kind: "family", name: "  Família Silva " })),
    ).toEqual({
      ok: true,
      data: { kind: "family", name: "Família Silva" },
    });
  });

  it("família sem nome ou com nome longo", () => {
    const vazio = parseStart(form({ kind: "family", name: " " }));
    const longo = parseStart(form({ kind: "family", name: "a".repeat(81) }));
    expect(vazio.ok || longo.ok).toBe(false);
    if (vazio.ok || longo.ok) return;
    expect(vazio.fieldErrors.name).toBe("family.required");
    expect(longo.fieldErrors.name).toBe("family.tooLong");
  });

  it("sem escolha, pede para escolher", () => {
    const r = parseStart(form({ kind: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.kind).toBe("kind.required");
  });
});

describe("catálogo pt-BR", () => {
  it("todo código de erro tem texto", () => {
    for (const [k, v] of Object.entries(ptBR.errors)) {
      expect(v.trim().length, k).toBeGreaterThan(0);
    }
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
