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
  deleteBenefitCredit,
  listBenefitCredits,
  listMyBenefits,
  recordBenefitCredit,
} from "@/modules/finance/benefits/service";
import { listMonth, recordExpense } from "@/modules/finance/expenses/service";
import { getAvailability } from "@/modules/finance/ledger/service";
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
  const people = await read((tx) => listPeople(tx));
  const leo = people.find((p) => p.displayName === "Leo");
  const ana = people.find((p) => p.displayName === "Ana");
  if (!leo || !ana) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, leo.memberId, {
    items: [
      { name: "Pix Leo", kind: "pix", payer: "shared" },
      { name: "VR Leo", kind: "benefit", payer: "me" },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, ana.memberId, {
    items: [{ name: "Pix Ana", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const inst = (n: string) => methods.find((m) => m.name === n)?.instrumentId;
  const actor = { workspaceId, memberId: leo.memberId };
  const anaActor = { workspaceId, memberId: ana.memberId };
  const credit = (extra: Record<string, unknown> = {}, who = actor) =>
    recordBenefitCredit(ctx.db, who, {
      instrumentId: inst("VR Leo"),
      amountMinor: 80_000,
      date: "2026-12-05",
      key: newId(),
      ...extra,
    });
  const mine = (who = actor) => read((tx) => listMyBenefits(tx, who.memberId));
  const avail = () => read((tx) => getAvailability(tx));
  const food = cats.find((c) => c.systemKey === "food")?.id;
  return {
    workspaceId,
    actor,
    anaActor,
    inst,
    credit,
    mine,
    avail,
    food,
    read,
  };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("VR: top-up and balance", () => {
  it("a top-up raises the VR balance and leaves free money alone", async () => {
    const f = await family();
    const before = await f.avail();
    await f.credit();
    const after = await f.avail();
    expect(after.benefitMinor - before.benefitMinor).toBe(80_000);
    expect(after.freeMinor).toBe(before.freeMinor);
    const [vr] = await f.mine();
    expect(vr).toMatchObject({ name: "VR Leo", balanceMinor: 80_000 });
  });

  it("a food expense on VR lowers the balance; a top-up isn't spending", async () => {
    const f = await family();
    await f.credit();
    await recordExpense(ctx.db, f.actor, {
      amountMinor: 12_500,
      categoryId: f.food,
      instrumentId: f.inst("VR Leo"),
      belongsTo: "me",
      purchaseDate: "2026-12-06",
      key: newId(),
    });
    const [vr] = await f.mine();
    expect(vr?.balanceMinor).toBe(67_500);
    const month = await f.read((tx) => listMonth(tx, "2026-12"));
    expect(month.totalMinor).toBe(12_500);
  });

  it("someone without VR sees nothing about VR", async () => {
    const f = await family();
    await f.credit();
    expect(await f.mine(f.anaActor)).toEqual([]);
  });

  it("only tops up your own VR, and only on a VR method", async () => {
    const f = await family();
    expect(await codeOf(f.credit({}, f.anaActor))).toBe("instrument_not_yours");
    expect(await codeOf(f.credit({ instrumentId: f.inst("Pix Leo") }))).toBe(
      "not_benefit",
    );
  });

  it("the same key saves one top-up", async () => {
    const f = await family();
    const key = newId();
    const a = await f.credit({ key });
    const b = await f.credit({ key });
    expect([a.created, b.created]).toEqual([true, false]);
    expect((await f.mine())[0]?.balanceMinor).toBe(80_000);
  });

  it("lists the latest top-ups and only allows undoing your own", async () => {
    const f = await family();
    const a = await f.credit({ amountMinor: 50_000, date: "2026-11-05" });
    await f.credit({ amountMinor: 80_000, date: "2026-12-05" });
    let list = await f.read((tx) => listBenefitCredits(tx, f.actor.memberId));
    expect(list.map((c) => c.amountMinor)).toEqual([80_000, 50_000]);
    expect(await codeOf(deleteBenefitCredit(ctx.db, f.anaActor, a.id))).toBe(
      "credit_not_found",
    );
    await deleteBenefitCredit(ctx.db, f.actor, a.id);
    list = await f.read((tx) => listBenefitCredits(tx, f.actor.memberId));
    expect(list.map((c) => c.amountMinor)).toEqual([80_000]);
    expect((await f.mine())[0]?.balanceMinor).toBe(80_000);
  });

  it("invalid input is rejected", async () => {
    const f = await family();
    for (const bad of [
      { amountMinor: 0 },
      { amountMinor: 1.5 },
      { date: "2026-02-30" },
      { key: "x" },
      { instrumentId: "x" },
    ]) {
      await expect(f.credit(bad)).rejects.toBeDefined();
    }
  });

  it("another household can't see the VR", async () => {
    const a = await family();
    const b = await family();
    await a.credit();
    expect((await b.mine())[0]?.balanceMinor).toBe(0);
    expect((await b.avail()).benefitMinor).toBe(0);
  });
});
