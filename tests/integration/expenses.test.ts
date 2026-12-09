import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { newId } from "@/lib/ids";
import {
  deleteExpense,
  getExpense,
  listMonth,
  recordExpense,
  updateExpense,
} from "@/modules/finance/expenses/service";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/modules/finance/payments/service";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

// Family with Leo (login) and Ana (no login), each with their own methods.
async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Família Teste",
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const read = <T>(fn: Parameters<typeof withWorkspace<T>>[2]) =>
    withWorkspace(ctx.db, workspaceId, fn);
  const [leo, ana] = await read((tx) => listPeople(tx));
  if (!leo || !ana) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, leo.memberId, {
    items: [
      { name: "Pix", kind: "pix", payer: "shared" },
      { name: "VR Leo", kind: "benefit", payer: "me" },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, ana.memberId, {
    items: [{ name: "Pix Ana", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const method = (name: string) =>
    methods.find((m) => m.name === name)?.instrumentId ?? "";
  const cat = (key: string) => cats.find((c) => c.systemKey === key)?.id ?? "";
  const actor = { workspaceId, memberId: leo.memberId };
  return { workspaceId, leo, ana, actor, method, cat, read };
}

const base = (f: Awaited<ReturnType<typeof family>>) => ({
  amountMinor: 5000,
  categoryId: f.cat("food"),
  instrumentId: f.method("Pix"),
  belongsTo: "shared",
  purchaseDate: "2026-12-04",
  key: newId(),
});

describe("record an expense", () => {
  it("saves and shows up in the month list with the total", async () => {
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

  it("belongs-to can be the other family member, even without a login", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      belongsTo: f.ana.memberId,
    });
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item).toMatchObject({
      ownership: "individual",
      ownerName: "Ana",
    });
  });

  it("'me' becomes personal to whoever recorded it", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, { ...base(f), belongsTo: "me" });
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item).toMatchObject({ ownership: "individual", ownerName: "Leo" });
  });

  it("can't use someone else's payment method", async () => {
    const f = await family();
    await expect(
      recordExpense(ctx.db, f.actor, {
        ...base(f),
        instrumentId: f.method("Pix Ana"),
      }),
    ).rejects.toThrow("instrument_not_yours");
  });

  it("double click (same key) saves once", async () => {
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

  it("VR works for any category, not just food", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      instrumentId: f.method("VR Leo"),
      categoryId: f.cat("leisure"),
    });
    await recordExpense(ctx.db, f.actor, {
      ...base(f),
      instrumentId: f.method("VR Leo"),
      categoryId: f.cat("health"),
    });
  });

  it("belongs-to must be in this household", async () => {
    const a = await family();
    const b = await family();
    await expect(
      recordExpense(ctx.db, a.actor, {
        ...base(a),
        belongsTo: b.ana.memberId,
      }),
    ).rejects.toThrow("member_not_found");
  });

  it("the month filters by purchase date", async () => {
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

  it("rejects zero amount, decimals, invalid date and extra fields", async () => {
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

describe("solo users", () => {
  it("there's no 'ours' expense", async () => {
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

describe("edit and delete an expense", () => {
  const edit = (
    f: Awaited<ReturnType<typeof family>>,
    over: Record<string, unknown> = {},
  ) => {
    const { key: _key, ...rest } = base(f);
    return { ...rest, ...over };
  };

  it("edits amount, category, belongs-to and date (the month follows)", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    await updateExpense(
      ctx.db,
      f.actor,
      id,
      edit(f, {
        amountMinor: 7990,
        categoryId: f.cat("leisure"),
        belongsTo: f.ana.memberId,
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
      ownerName: "Ana",
      description: "Cinema",
      purchaseDate: "2026-11-28",
    });
  });

  it("getExpense returns the expense to fill the form, only for the recorder", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, {
      ...base(f),
      belongsTo: f.ana.memberId,
    });
    const got = await f.read((tx) => getExpense(tx, f.actor.memberId, id));
    expect(got).toMatchObject({
      id,
      amountMinor: 5000,
      belongsTo: f.ana.memberId,
    });
    const other = await f.read((tx) => getExpense(tx, f.ana.memberId, id));
    expect(other).toBeNull();
  });

  it("only the recorder can edit or delete", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    const ana = { workspaceId: f.workspaceId, memberId: f.ana.memberId };
    await expect(updateExpense(ctx.db, ana, id, edit(f))).rejects.toThrow(
      "expense_not_found",
    );
    await expect(deleteExpense(ctx.db, ana, id)).rejects.toThrow(
      "expense_not_found",
    );
  });

  it("another household can't find the expense", async () => {
    const a = await family();
    const b = await family();
    const { id } = await recordExpense(ctx.db, a.actor, base(a));
    await expect(deleteExpense(ctx.db, b.actor, id)).rejects.toThrow(
      "expense_not_found",
    );
  });

  it("rules still apply on edit: the method must be yours, and VR accepts any category", async () => {
    const f = await family();
    const { id } = await recordExpense(ctx.db, f.actor, base(f));
    await expect(
      updateExpense(
        ctx.db,
        f.actor,
        id,
        edit(f, { instrumentId: f.method("Pix Ana") }),
      ),
    ).rejects.toThrow("instrument_not_yours");
    await updateExpense(
      ctx.db,
      f.actor,
      id,
      edit(f, {
        instrumentId: f.method("VR Leo"),
        categoryId: f.cat("leisure"),
      }),
    );
  });

  it("deleting removes it from the list and total without deleting the row (soft delete)", async () => {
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

  it("the list says which expenses the person can edit", async () => {
    const f = await family();
    await recordExpense(ctx.db, f.actor, base(f));
    const [item] = (await f.read((tx) => listMonth(tx, "2026-12"))).items;
    expect(item?.registeredByMemberId).toBe(f.actor.memberId);
  });
});
