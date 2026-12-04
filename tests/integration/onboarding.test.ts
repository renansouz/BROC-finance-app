import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { withWorkspace } from "@/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
  onboardingStep,
} from "@/domain/households/service";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/domain/payments/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

async function newFamily(name = "Família Teste") {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name,
    displayName: "Renan",
    kind: "family",
  });
  return { userId, workspaceId };
}

describe("pessoas da família antes do login (S-75)", () => {
  it("adiciona pessoas sem login, cada uma com o seu portador", async () => {
    const { workspaceId } = await newFamily();
    await addPeople(ctx.db, workspaceId, { names: [" Nicole ", "Mãe"] });
    const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    expect(people.map((p) => [p.displayName, p.hasLogin, p.role])).toEqual([
      ["Renan", true, "owner"],
      ["Nicole", false, "member"],
      ["Mãe", false, "member"],
    ]);
    expect(people.every((p) => p.holderId)).toBe(true);
  });

  it("recusa lista vazia, nome vazio e mais de 8 pessoas", async () => {
    const { workspaceId } = await newFamily();
    await expect(
      addPeople(ctx.db, workspaceId, { names: [] }),
    ).rejects.toThrow();
    await expect(
      addPeople(ctx.db, workspaceId, { names: [" "] }),
    ).rejects.toThrow();
    await expect(
      addPeople(ctx.db, workspaceId, {
        names: Array.from({ length: 9 }, (_, i) => `P${i}`),
      }),
    ).rejects.toThrow();
  });
});

describe("categorias padrão (S-77)", () => {
  it("toda casa nova nasce com as 6 categorias da planilha, por chave", async () => {
    const { workspaceId } = await newFamily();
    const cats = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listCategories(tx),
    );
    expect(cats.map((c) => c.systemKey)).toEqual([
      "food",
      "transport",
      "housing",
      "leisure",
      "health",
      "education",
    ]);
    expect(cats.find((c) => c.systemKey === "food")?.benefitAllowed).toBe(true);
  });
});

describe("meios de pagamento de cada pessoa (S-76, S-78)", () => {
  it("cada um cadastra os seus: só eu = conta da pessoa; dividido = conta dos dois", async () => {
    const { workspaceId } = await newFamily();
    const [renan] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await createPaymentMethods(ctx.db, workspaceId, renan?.memberId ?? "", {
      items: [
        { name: "Crédito Renan", kind: "credit", payer: "me" },
        { name: "Pix da casa", kind: "pix", payer: "shared" },
        { name: "VR", kind: "benefit", payer: "me" },
      ],
    });
    const methods = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPaymentMethods(tx),
    );
    expect(
      methods.map((m) => [
        m.name,
        m.instrumentType,
        m.accountType,
        m.ownership,
        m.payerName,
        m.restricted,
      ]),
    ).toEqual([
      [
        "Crédito Renan",
        "credit_card",
        "credit_liability",
        "individual",
        "Renan",
        false,
      ],
      ["Pix da casa", "pix", "checking", "shared", null, false],
      ["VR", "benefit_card", "benefit", "individual", "Renan", true],
    ]);
  });

  it("não dá para cadastrar em nome de outra pessoa nem com quem paga solto", async () => {
    const { workspaceId } = await newFamily();
    const [renan] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await expect(
      createPaymentMethods(ctx.db, workspaceId, renan?.memberId ?? "", {
        items: [{ name: "Pix", kind: "pix", payerMemberId: renan?.memberId }],
      }),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it("quem registra precisa ser desta casa", async () => {
    const a = await newFamily("Casa A");
    const b = await newFamily("Casa B");
    const [estranho] = await withWorkspace(ctx.db, b.workspaceId, (tx) =>
      listPeople(tx),
    );
    await expect(
      createPaymentMethods(ctx.db, a.workspaceId, estranho?.memberId ?? "", {
        items: [{ name: "Pix", kind: "pix", payer: "me" }],
      }),
    ).rejects.toThrow("member_not_found");
    const methods = await withWorkspace(ctx.db, a.workspaceId, (tx) =>
      listPaymentMethods(tx),
    );
    expect(methods).toHaveLength(0);
  });

  it("quem usa sozinho não tem conta dividida", async () => {
    const userId = newId();
    await addAuthUser(ctx.db, userId);
    const { workspaceId, memberId } = await createFirstHouse(ctx.db, userId, {
      name: "Ana",
      displayName: "Ana",
      kind: "individual",
    }).then(async (r) => ({
      ...r,
      memberId:
        (await withWorkspace(ctx.db, r.workspaceId, (tx) => listPeople(tx)))[0]
          ?.memberId ?? "",
    }));
    await expect(
      createPaymentMethods(ctx.db, workspaceId, memberId, {
        items: [{ name: "Pix", kind: "pix", payer: "shared" }],
      }),
    ).rejects.toThrow("shared_needs_family");
  });

  it("recusa tipo desconhecido e lista vazia", async () => {
    const { workspaceId } = await newFamily();
    const [renan] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    const me = renan?.memberId ?? "";
    await expect(
      createPaymentMethods(ctx.db, workspaceId, me, {
        items: [{ name: "X", kind: "bitcoin", payer: "me" }],
      }),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      createPaymentMethods(ctx.db, workspaceId, me, { items: [] }),
    ).rejects.toBeInstanceOf(ZodError);
  });
});

describe("em que passo do começo a pessoa está", () => {
  it("família: tipo, pessoas, pagamento (o de cada pessoa), pronto", async () => {
    const userId = newId();
    await addAuthUser(ctx.db, userId);
    expect((await onboardingStep(ctx.db, userId)).step).toBe("kind");
    const { workspaceId } = await createFirstHouse(ctx.db, userId, {
      name: "Família X",
      displayName: "Renan",
      kind: "family",
    });
    expect((await onboardingStep(ctx.db, userId)).step).toBe("people");
    await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
    expect((await onboardingStep(ctx.db, userId)).step).toBe("payment");
    const [renan, nicole] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    // O meio da Nicole não conclui o passo do Renan: cada um responde o seu.
    await createPaymentMethods(ctx.db, workspaceId, nicole?.memberId ?? "", {
      items: [{ name: "Pix Nicole", kind: "pix", payer: "me" }],
    });
    expect((await onboardingStep(ctx.db, userId)).step).toBe("payment");
    await createPaymentMethods(ctx.db, workspaceId, renan?.memberId ?? "", {
      items: [{ name: "Pix", kind: "pix", payer: "me" }],
    });
    expect((await onboardingStep(ctx.db, userId)).step).toBe("done");
  });

  it("sozinho pula o passo das pessoas", async () => {
    const userId = newId();
    await addAuthUser(ctx.db, userId);
    await createFirstHouse(ctx.db, userId, {
      name: "Ana",
      displayName: "Ana",
      kind: "individual",
    });
    expect((await onboardingStep(ctx.db, userId)).step).toBe("payment");
  });
});
