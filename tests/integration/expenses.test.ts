import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  deleteExpense,
  getExpense,
  listMonth,
  recordExpense,
  updateExpense,
} from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import { LedgerError } from "@/domain/ledger/service";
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

// Família com Renan (login) e Nicole (sem login), cada um com os seus meios.
async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Família Teste",
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const [renan, nicole] = await read((tx) => listPeople(tx));
  if (!renan || !nicole) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, renan.memberId, {
    items: [
      { name: "Pix", kind: "pix", payer: "shared" },
      { name: "VR Renan", kind: "benefit", payer: "me" },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, nicole.memberId, {
    items: [{ name: "Pix Nicole", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const method = (name: string) =>
    methods.find((m) => m.name === name)?.instrumentId ?? "";
  const cat = (key: string) => cats.find((c) => c.systemKey === key)?.id ?? "";
  const actor = { workspaceId, memberId: renan.memberId };
  return { workspaceId, renan, nicole, actor, method, cat, read };
}

const base = (f: Awaited<ReturnType<typeof family>>) => ({
  amountMinor: 5000,
  categoryId: f.cat("food"),
  instrumentId: f.method("Pix"),
  belongsTo: "shared",
  purchaseDate: "2026-12-04",
  key: newId(),
});

describe("anotar gasto (E3)", () => {
  it("grava e aparece na lista do mês com o total", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      description: " Mercado ",
    });
    const month = await f.read((tx) => listMonth(tx, "2026-12"));
    expect(month.totalMinor).toBe(5000);
    expect(month.items).toHaveLength(1);
    expect(month.items[0]).toMatchObject({
      amountMinor: 5000,
      categoryKey: "food",
      instrumentName: "Pix",
      ownership: "shared",
      ownerName: null,
      description: "Mercado",
      purchaseDate: "2026-12-04",
    });
  });

  it("de quem é pode ser a outra pessoa da família, mesmo sem login", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      belongsTo: f.nicole.memberId,
    });
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item).toMatchObject({
      ownership: "individual",
      ownerName: "Nicole",
    });
  });

  it("'meu' vira individual da pessoa que anotou", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, { ...base(f), belongsTo: "me" });
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item).toMatchObject({ ownership: "individual", ownerName: "Renan" });
  });

  it("não deixa usar o meio de pagamento de outra pessoa", async () => {
    const f = await family();
    await expect(
      recordExpense(ctx.db, f.actor, {
        ...base(f),
        instrumentId: f.method("Pix Nicole"),
      }),
    ).rejects.toThrow("instrument_not_yours");
  });

  it("clique duplo (mesma chave) grava uma vez só", async () => {
    const f = await family();
    const input = base(f);
    const [a, b] = await Promise.all([
      recordExpense(ctx.db, f.actor, input),
      recordExpense(ctx.db, f.actor, input),
    ]);
    expect(a.id).toBe(b.id);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    expect((await f.read((tx) => listMonth(tx, "2026-12"))).items).toHaveLength(
      1,
    );
  });

  it("VR só em alimentação (regra do benefício)", async () => {
    const f = await family();
    await expect(
      recordExpense(ctx.db, f.actor, {
        ...base(f),
        instrumentId: f.method("VR Renan"),
        categoryId: f.cat("leisure"),
      }),
    ).rejects.toBeInstanceOf(LedgerError);
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      instrumentId: f.method("VR Renan"),
    });
  });

  it("de quem é precisa ser desta casa", async () => {
    const a = await family();
    const b = await family();
    await expect(
      recordExpense(ctx.db, a.actor, {
        ...base(a),
        belongsTo: b.nicole.memberId,
      }),
    ).rejects.toThrow("member_not_found");
  });

  it("o mês filtra pela data da compra", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      purchaseDate: "2026-11-30",
    });
    await recordExpense(ctx.db, f.actor, { ...base(f), amountMinor: 1234 });
    const dez = await f.read((tx) => listMonth(tx, "2026-12"));
    const nov = await f.read((tx) => listMonth(tx, "2026-11"));
    expect([dez.totalMinor, nov.totalMinor]).toEqual([1234, 5000]);
  });

  it("recusa valor zero, decimal, data inválida e campo a mais", async () => {
    const f = await family();
    for (const bad of [
      { amountMinor: 0 },
      { amountMinor: 10.5 },
      { purchaseDate: "2026-02-30" },
      { extra: 1 },
    ]) {
      await expect(
        recordExpense(ctx.db, f.actor, { ...base(f), ...bad }),
      ).rejects.toThrow();
    }
  });
});

describe("quem usa sozinho", () => {
  it("não tem gasto 'nosso'", async () => {
    const userId = newId();
    await addAuthUser(ctx.db, userId);
    const { workspaceId } = await createFirstHouse(ctx.db, userId, {
      name: "Ana",
      displayName: "Ana",
      kind: "individual",
    });
    const [ana] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPeople(tx),
    );
    await createPaymentMethods(ctx.db, workspaceId, ana?.memberId ?? "", {
      items: [{ name: "Pix", kind: "pix", payer: "me" }],
    });
    const [pix] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listPaymentMethods(tx),
    );
    const [food] = await withWorkspace(ctx.db, workspaceId, (tx) =>
      listCategories(tx),
    );
    const actor = { workspaceId, memberId: ana?.memberId ?? "" };
    const input = {
      amountMinor: 100,
      categoryId: food?.id,
      instrumentId: pix?.instrumentId,
      purchaseDate: "2026-12-04",
      key: newId(),
    };
    await expect(
      recordExpense(ctx.db, actor, { ...input, belongsTo: "shared" }),
    ).rejects.toThrow("shared_needs_family");
    await recordExpense(ctx.db, actor, { ...input, belongsTo: "me" });
  });
});

describe("editar e excluir gasto (F2-29)", () => {
  const edit = (
    f: Awaited<ReturnType<typeof family>>,
    over: Record<string, unknown> = {},
  ) => {
    const { key: _key, ...rest } = base(f);
    return { ...rest, ...over };
  };

  it("edita valor, categoria, de quem é e a data (o mês acompanha)", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    await updateExpense(
      ctx.db,
      f.actor,
      id,
      edit(f, {
        amountMinor: 7990,
        categoryId: f.cat("leisure"),
        belongsTo: f.nicole.memberId,
        purchaseDate: "2026-11-28",
        description: "Cinema",
      }),
    );
    const dez = await f.read((tx) => listMonth(tx, "2026-12"));
    const nov = await f.read((tx) => listMonth(tx, "2026-11"));
    expect(dez.items).toHaveLength(0);
    expect(nov.items[0]).toMatchObject({
      amountMinor: 7990,
      categoryKey: "leisure",
      ownerName: "Nicole",
      description: "Cinema",
      purchaseDate: "2026-11-28",
    });
  });

  it("getExpense devolve o gasto para preencher o formulário, só para quem anotou", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, {
      ...base(f),
      belongsTo: f.nicole.memberId,
    });
    const got = await f.read((tx) => getExpense(tx, f.actor.memberId, id));
    expect(got).toMatchObject({
      id,
      amountMinor: 5000,
      belongsTo: f.nicole.memberId,
    });
    const other = await f.read((tx) => getExpense(tx, f.nicole.memberId, id));
    expect(other).toBeNull();
  });

  it("só quem anotou pode editar ou excluir", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    const nicole = { workspaceId: f.workspaceId, memberId: f.nicole.memberId };
    await expect(updateExpense(ctx.db, nicole, id, edit(f))).rejects.toThrow(
      "expense_not_found",
    );
    await expect(deleteExpense(ctx.db, nicole, id)).rejects.toThrow(
      "expense_not_found",
    );
  });

  it("outra casa não acha o gasto", async () => {
    const a = await family();
    const b = await family();
    const { id } = await recordExpense(ctx.db, a.actor, base(a));
    await expect(deleteExpense(ctx.db, b.actor, id)).rejects.toThrow(
      "expense_not_found",
    );
  });

  it("as regras valem na edição: meio de outra pessoa e VR fora de alimentação", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    await expect(
      updateExpense(
        ctx.db,
        f.actor,
        id,
        edit(f, { instrumentId: f.method("Pix Nicole") }),
      ),
    ).rejects.toThrow("instrument_not_yours");
    await expect(
      updateExpense(
        ctx.db,
        f.actor,
        id,
        edit(f, {
          instrumentId: f.method("VR Renan"),
          categoryId: f.cat("leisure"),
        }),
      ),
    ).rejects.toBeInstanceOf(LedgerError);
  });

  it("excluir tira da lista e do total, sem apagar o registro (exclusão lógica)", async () => {
    const f = await family();
    const a = await recordExpense(ctx.db, f.actor, base(f));
    await recordExpense(ctx.db, f.actor, { ...base(f), amountMinor: 100 });
    await deleteExpense(ctx.db, f.actor, a.id);
    const month = await f.read((tx) => listMonth(tx, "2026-12"));
    expect(month.totalMinor).toBe(100);
    expect(month.items).toHaveLength(1);
    await expect(deleteExpense(ctx.db, f.actor, a.id)).rejects.toThrow(
      "expense_not_found",
    );
  });

  it("a lista diz quais gastos a pessoa pode editar", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, base(f));
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item?.registeredByMemberId).toBe(f.actor.memberId);
  });
});
