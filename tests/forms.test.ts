import { describe, expect, it } from "vitest";
import {
  afterSignUpPath,
  parsePeople,
  parseSignIn,
  parseSignUp,
  parseStart,
  safeNext,
} from "@/core/forms";
import { ptBR } from "@/core/i18n/messages/pt-BR";
import { stepPath } from "@/core/onboarding";
import { parsePayment } from "@/modules/finance/forms";

const form = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};

describe("parseSignUp", () => {
  it("accepts valid data and normalizes the email", () => {
    const r = parseSignUp(
      form({
        name: "  Leo ",
        email: " Leo@Example.COM ",
        password: "senha-forte-1",
      }),
    );
    expect(r).toEqual({
      ok: true,
      data: {
        name: "Leo",
        email: "leo@example.com",
        password: "senha-forte-1",
      },
    });
  });

  it("flags each bad field with its error code", () => {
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

  it("never returns the password in the form values", () => {
    const r = parseSignUp(form({ name: "", email: "", password: "x" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.values).not.toHaveProperty("password");
  });

  it("rejects a password over 128 chars", () => {
    const r = parseSignUp(
      form({ name: "A", email: "a@b.co", password: "x".repeat(129) }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.password).toBe("password.tooLong");
  });

  it("treats a missing field as empty", () => {
    const r = parseSignUp(new FormData());
    expect(r.ok).toBe(false);
  });
});

describe("parseSignIn", () => {
  it("accepts an email and any non-empty password", () => {
    expect(parseSignIn(form({ email: "a@b.co", password: "x" }))).toEqual({
      ok: true,
      data: { email: "a@b.co", password: "x" },
    });
  });

  it("asks for the password when empty", () => {
    const r = parseSignIn(form({ email: "a@b.co", password: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors).toEqual({ password: "password.required" });
  });
});

describe("parseStart (solo or family)", () => {
  it("solo doesn't ask for a name", () => {
    expect(parseStart(form({ kind: "individual", name: "" }))).toEqual({
      ok: true,
      data: { kind: "individual" },
    });
  });

  it("family trims the name", () => {
    expect(
      parseStart(form({ kind: "family", name: "  Família Silva " })),
    ).toEqual({
      ok: true,
      data: { kind: "family", name: "Família Silva" },
    });
  });

  it("family without a name or with a long name", () => {
    const vazio = parseStart(form({ kind: "family", name: " " }));
    const longo = parseStart(form({ kind: "family", name: "a".repeat(81) }));
    expect(vazio.ok || longo.ok).toBe(false);
    if (vazio.ok || longo.ok) return;
    expect(vazio.fieldErrors.name).toBe("family.required");
    expect(longo.fieldErrors.name).toBe("family.tooLong");
  });

  it("no choice asks to choose", () => {
    const r = parseStart(form({ kind: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.kind).toBe("kind.required");
  });
});

describe("pt-BR catalog", () => {
  it("every error code has copy", () => {
    for (const [k, v] of Object.entries(ptBR.errors)) {
      expect(v.trim().length, k).toBeGreaterThan(0);
    }
  });
});

describe("safeNext (no redirects outside the app)", () => {
  it.each([
    ["/app", "/app"],
    ["/app/gastos?mes=2026-12", "/app/gastos?mes=2026-12"],
    [
      "/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    ],
  ])("accepts %s", (input, out) => {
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

describe("afterSignUpPath (where a new account goes)", () => {
  it("follows the invite when it came from one", () => {
    expect(
      afterSignUpPath("/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"),
    ).toBe("/convite/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  });
  it.each([[null], [""], ["/app"], ["https://golpe.com"], ["/convite/x"]])(
    "without a valid invite (%s) starts a new household",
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
  it("trims and ignores empty fields", () => {
    expect(parsePeople(multi([" Ana ", "", "Mãe"]))).toEqual({
      ok: true,
      data: { names: ["Ana", "Mãe"] },
    });
  });
  it("asks for at least one name", () => {
    const r = parsePeople(multi(["", " "]));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.names).toBe("people.required");
  });
  it("at most 8, each name up to 60", () => {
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
  it("accepts the list and trims the names", () => {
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
      JSON.stringify([{ name: "Pix", kind: "pix", payer: "Ana" }]),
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

describe("parsePayment: credit card with closing and due days", () => {
  const items = (list: unknown[]) => {
    const f = new FormData();
    f.set("items", JSON.stringify(list));
    return parsePayment(f);
  };
  const credit = { name: "Crédito", kind: "credit", payer: "me" };
  it("credit takes both days", () => {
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
  ])("credit %s needs both", (_, days) => {
    const r = items([{ ...credit, ...days }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.items).toBe("payment.cardDays");
  });
  it.each([
    [{ closingDay: 0, dueDay: 20 }],
    [{ closingDay: 10, dueDay: 32 }],
    [{ closingDay: 1.5, dueDay: 20 }],
  ])("day outside 1 to 31 (%j) is rejected", (days) => {
    expect(items([{ ...credit, ...days }]).ok).toBe(false);
  });
  it("only credit has those days", () => {
    const r = items([
      { name: "Pix", kind: "pix", payer: "me", closingDay: 10, dueDay: 20 },
    ]);
    expect(r.ok).toBe(false);
  });
  it("other methods have no days", () => {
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
