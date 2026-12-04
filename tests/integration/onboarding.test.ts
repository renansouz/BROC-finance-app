import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

describe("meios de pagamento (S-76)", () => {
  it("cria conta e instrumento; quem paga é o dono da conta", async () => {
    const { workspaceId } = await newFamily();
    await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
    const [renan, nicole] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await createPaymentMethods(ctx.db, workspaceId, {
      items: [
        {
          name: "Crédito Renan",
          kind: "credit",
          payerMemberId: renan?.memberId,
        },
        { name: "Pix Nicole", kind: "pix", payerMemberId: nicole?.memberId },
        { name: "VR", kind: "benefit", payerMemberId: renan?.memberId },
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
        m.payerName,
        m.restricted,
      ]),
    ).toEqual([
      ["Crédito Renan", "credit_card", "credit_liability", "Renan", false],
      ["Pix Nicole", "pix", "checking", "Nicole", false],
      ["VR", "benefit_card", "benefit", "Renan", true],
    ]);
  });

  it("não aceita quem paga de outra casa", async () => {
    const a = await newFamily("Casa A");
    const b = await newFamily("Casa B");
    const [estranho] = await withWorkspace(ctx.db, b.workspaceId, (tx) =>
      listPeople(tx),
    );
    await expect(
      createPaymentMethods(ctx.db, a.workspaceId, {
        items: [
          { name: "Pix", kind: "pix", payerMemberId: estranho?.memberId },
        ],
      }),
    ).rejects.toThrow();
    const methods = await withWorkspace(ctx.db, a.workspaceId, (tx) =>
      listPaymentMethods(tx),
    );
    expect(methods).toHaveLength(0);
  });

  it("recusa tipo desconhecido e lista vazia", async () => {
    const { workspaceId } = await newFamily();
    const [renan] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await expect(
      createPaymentMethods(ctx.db, workspaceId, {
        items: [{ name: "X", kind: "bitcoin", payerMemberId: renan?.memberId }],
      }),
    ).rejects.toThrow();
    await expect(
      createPaymentMethods(ctx.db, workspaceId, { items: [] }),
    ).rejects.toThrow();
  });
});

describe("em que passo do começo a pessoa está", () => {
  it("família: tipo, pessoas, pagamento, pronto", async () => {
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
    const [renan] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await createPaymentMethods(ctx.db, workspaceId, {
      items: [{ name: "Pix", kind: "pix", payerMemberId: renan?.memberId }],
    });
    const done = await onboardingStep(ctx.db, userId);
    expect(done.step).toBe("done");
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
