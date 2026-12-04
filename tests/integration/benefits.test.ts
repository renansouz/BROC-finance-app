import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  deleteBenefitCredit,
  listBenefitCredits,
  listMyBenefits,
  recordBenefitCredit,
} from "@/domain/benefits/service";
import { listMonth, recordExpense } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import { getAvailability } from "@/domain/ledger/service";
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
  const people = await read((tx) => listPeople(tx));
  const renan = people.find((p) => p.displayName === "Renan");
  const nicole = people.find((p) => p.displayName === "Nicole");
  if (!renan || !nicole) throw new Error("pessoas");
  await createPaymentMethods(ctx.db, workspaceId, renan.memberId, {
    items: [
      { name: "Pix Renan", kind: "pix", payer: "shared" },
      { name: "VR Renan", kind: "benefit", payer: "me" },
    ],
  });
  await createPaymentMethods(ctx.db, workspaceId, nicole.memberId, {
    items: [{ name: "Pix Nicole", kind: "pix", payer: "me" }],
  });
  const methods = await read((tx) => listPaymentMethods(tx));
  const cats = await read((tx) => listCategories(tx));
  const inst = (n: string) => methods.find((m) => m.name === n)?.instrumentId;
  const actor = { workspaceId, memberId: renan.memberId };
  const nicoleActor = { workspaceId, memberId: nicole.memberId };
  const credit = (extra: Record<string, unknown> = {}, who = actor) =>
    recordBenefitCredit(ctx.db, who, {
      instrumentId: inst("VR Renan"),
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
    nicoleActor,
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

describe("VR: recarga e saldo (E7)", () => {
  it("a recarga aumenta o saldo do VR e não mexe no saldo livre", async () => {
    const f = await family();
    const before = await f.avail();
    await f.credit();
    const after = await f.avail();
    expect(after.benefitMinor - before.benefitMinor).toBe(80_000);
    expect(after.freeMinor).toBe(before.freeMinor);
    const [vr] = await f.mine();
    expect(vr).toMatchObject({ name: "VR Renan", balanceMinor: 80_000 });
  });

  it("gasto em alimentação no VR desconta do saldo; recarga não entra no consumo", async () => {
    const f = await family();
    await f.credit();
    await recordExpense(ctx.db, f.actor, {
      amountMinor: 12_500,
      categoryId: f.food,
      instrumentId: f.inst("VR Renan"),
      belongsTo: "me",
      purchaseDate: "2026-12-06",
      key: newId(),
    });
    const [vr] = await f.mine();
    expect(vr?.balanceMinor).toBe(67_500);
    const month = await f.read((tx) => listMonth(tx, "2026-12"));
    expect(month.totalMinor).toBe(12_500);
  });

  it("quem não tem VR não vê nada de VR", async () => {
    const f = await family();
    await f.credit();
    expect(await f.mine(f.nicoleActor)).toEqual([]);
  });

  it("só recarrega o próprio VR, e só em meio de VR", async () => {
    const f = await family();
    expect(await codeOf(f.credit({}, f.nicoleActor))).toBe(
      "instrument_not_yours",
    );
    expect(await codeOf(f.credit({ instrumentId: f.inst("Pix Renan") }))).toBe(
      "not_benefit",
    );
  });

  it("a mesma chave grava uma recarga só", async () => {
    const f = await family();
    const key = newId();
    const a = await f.credit({ key });
    const b = await f.credit({ key });
    expect([a.created, b.created]).toEqual([true, false]);
    expect((await f.mine())[0]?.balanceMinor).toBe(80_000);
  });

  it("lista as últimas recargas e permite desfazer só a própria", async () => {
    const f = await family();
    const a = await f.credit({ amountMinor: 50_000, date: "2026-11-05" });
    await f.credit({ amountMinor: 80_000, date: "2026-12-05" });
    let list = await f.read((tx) => listBenefitCredits(tx, f.actor.memberId));
    expect(list.map((c) => c.amountMinor)).toEqual([80_000, 50_000]);
    expect(await codeOf(deleteBenefitCredit(ctx.db, f.nicoleActor, a.id))).toBe(
      "credit_not_found",
    );
    await deleteBenefitCredit(ctx.db, f.actor, a.id);
    list = await f.read((tx) => listBenefitCredits(tx, f.actor.memberId));
    expect(list.map((c) => c.amountMinor)).toEqual([80_000]);
    expect((await f.mine())[0]?.balanceMinor).toBe(80_000);
  });

  it("entrada inválida é recusada", async () => {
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

  it("outra casa não vê o VR", async () => {
    const a = await family();
    const b = await family();
    await a.credit();
    expect((await b.mine())[0]?.balanceMinor).toBe(0);
    expect((await b.avail()).benefitMinor).toBe(0);
  });
});
