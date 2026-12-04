import { describe, expect, it } from "vitest";
import { ptBR } from "@/i18n/messages/pt-BR";
import {
  afterSignUpPath,
  parsePayment,
  parsePeople,
  parseSignIn,
  parseSignUp,
  parseStart,
  safeNext,
} from "@/lib/forms";
import { stepPath } from "@/lib/onboarding";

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
    [
      "/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    ],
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
    ["/convite/curto"],
    ["/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/extra"],
    ["/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA?x=1"],
    ["/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"],
  ])("recusa %s e volta para /app", (input) => {
    expect(safeNext(input)).toBe("/app");
  });
});

describe("afterSignUpPath (para onde vai quem acabou de criar a conta)", () => {
  it("segue o convite quando veio de um", () => {
    expect(
      afterSignUpPath("/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"),
    ).toBe("/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  });
  it.each([[null], [""], ["/app"], ["https://golpe.com"], ["/convite/x"]])(
    "sem convite válido (%s) começa a casa nova",
    (input) => {
      expect(afterSignUpPath(input)).toBe("/comecar");
    },
  );
});

describe("parsePeople", () => {
  const multi = (names: string[]) => {
    const f = new FormData();
    for (const n of names) f.append("names", n);
    return f;
  };
  it("apara e ignora campos vazios", () => {
    expect(parsePeople(multi([" Nicole ", "", "Mãe"]))).toEqual({
      ok: true,
      data: { names: ["Nicole", "Mãe"] },
    });
  });
  it("pede pelo menos um nome", () => {
    const r = parsePeople(multi(["", " "]));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.names).toBe("people.required");
  });
  it("no máximo 8 e cada nome até 60", () => {
    const muitos = parsePeople(
      multi(Array.from({ length: 9 }, (_, i) => `P${i}`)),
    );
    const longo = parsePeople(multi(["a".repeat(61)]));
    expect(muitos.ok || longo.ok).toBe(false);
    if (muitos.ok || longo.ok) return;
    expect(muitos.fieldErrors.names).toBe("people.tooMany");
    expect(longo.fieldErrors.names).toBe("people.tooLong");
  });
});

describe("parsePayment", () => {
  const withItems = (v: string) => form({ items: v });
  it("aceita a lista e apara os nomes", () => {
    const r = parsePayment(
      withItems(
        JSON.stringify([{ name: " Pix ", kind: "pix", payer: "shared" }]),
      ),
    );
    expect(r).toEqual({
      ok: true,
      data: { items: [{ name: "Pix", kind: "pix", payer: "shared" }] },
    });
  });
  it.each([
    ["lista vazia", "[]", "payment.required"],
    ["JSON quebrado", "{", "payment.invalid"],
    [
      "tipo desconhecido",
      JSON.stringify([{ name: "X", kind: "bitcoin", payer: "me" }]),
      "payment.invalid",
    ],
    [
      "nome vazio",
      JSON.stringify([{ name: " ", kind: "pix", payer: "me" }]),
      "payment.invalid",
    ],
    [
      "quem paga inventado",
      JSON.stringify([{ name: "Pix", kind: "pix", payer: "Nicole" }]),
      "payment.invalid",
    ],
    [
      "tentar mandar o id de outra pessoa",
      JSON.stringify([
        {
          name: "Pix",
          kind: "pix",
          payer: "me",
          payerMemberId: "0193a3a0-0000-7000-8000-000000000001",
        },
      ]),
      "payment.invalid",
    ],
  ])("%s", (_, raw, code) => {
    const r = parsePayment(withItems(raw));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.items).toBe(code);
  });
});

describe("parsePayment: cartão de crédito com fechamento e vencimento", () => {
  const items = (list: unknown[]) => {
    const f = new FormData();
    f.set("items", JSON.stringify(list));
    return parsePayment(f);
  };
  const credit = { name: "Crédito", kind: "credit", payer: "me" };
  it("crédito leva os dois dias", () => {
    const r = items([{ ...credit, closingDay: 10, dueDay: 20 }]);
    expect(r).toMatchObject({
      ok: true,
      data: { items: [{ closingDay: 10, dueDay: 20 }] },
    });
  });
  it.each([
    ["sem dias", {}],
    ["só o fechamento", { closingDay: 10 }],
    ["só o vencimento", { dueDay: 20 }],
  ])("crédito %s pede os dois", (_, days) => {
    const r = items([{ ...credit, ...days }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.items).toBe("payment.cardDays");
  });
  it.each([
    [{ closingDay: 0, dueDay: 20 }],
    [{ closingDay: 10, dueDay: 32 }],
    [{ closingDay: 1.5, dueDay: 20 }],
  ])("dia fora de 1 a 31 (%j) é recusado", (days) => {
    expect(items([{ ...credit, ...days }]).ok).toBe(false);
  });
  it("só o crédito tem esses dias", () => {
    const r = items([
      { name: "Pix", kind: "pix", payer: "me", closingDay: 10, dueDay: 20 },
    ]);
    expect(r.ok).toBe(false);
  });
  it("os outros meios seguem sem dias", () => {
    expect(items([{ name: "Pix", kind: "pix", payer: "me" }]).ok).toBe(true);
  });
});

describe("stepPath", () => {
  it.each([
    ["kind", "/comecar"],
    ["people", "/comecar/pessoas"],
    ["payment", "/comecar/pagamento"],
    ["done", "/app"],
  ] as const)("%s -> %s", (step, path) => {
    expect(stepPath(step)).toBe(path);
  });
});
