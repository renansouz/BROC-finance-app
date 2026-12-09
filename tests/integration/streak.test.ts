import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/core/households/service";
import { messagesFor } from "@/core/i18n";
import { newId } from "@/lib/ids";
import {
  deleteExpense,
  recordExpense,
} from "@/modules/finance/expenses/service";
import { importSheet } from "@/modules/finance/imports/service";
import { SHEET_HEADER } from "@/modules/finance/imports/sheet";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/modules/finance/payments/service";
import { recordingDays } from "@/modules/finance/streak/service";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

const SP = "America/Sao_Paulo";

async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa",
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
  for (const [who, name] of [
    [leo, "Pix Leo"],
    [ana, "Pix Ana"],
  ] as const) {
    await createPaymentMethods(ctx.db, workspaceId, who.memberId, {
      items: [{ name, kind: "pix", payer: "me" }],
    });
  }
  const methods = await read((tx) => listPaymentMethods(tx));
  const food = (await read((tx) => listCategories(tx))).find(
    (c) => c.systemKey === "food",
  )?.id;
  const method = (n: string) =>
    methods.find((m) => m.name === n)?.instrumentId ?? "";
  const actor = { workspaceId, memberId: leo.memberId };
  const anaActor = { workspaceId, memberId: ana.memberId };
  const spend = (who: typeof actor, pix: string) =>
    recordExpense(ctx.db, who, {
      amountMinor: 1000,
      categoryId: food ?? "",
      instrumentId: method(pix),
      belongsTo: "shared",
      purchaseDate: "2026-12-04",
      key: newId(),
    });
  const days = (who: typeof actor) =>
    read((tx) => recordingDays(tx, who.memberId, SP));
  // Moves the recorded-at instant to fake other days.
  const stamp = (id: string, iso: string) =>
    ctx.db.execute(
      sql`update transactions set created_at = ${iso}::timestamptz where id = ${id}`,
    );
  return { workspaceId, actor, anaActor, spend, days, stamp, read };
}

describe("days the person logged", () => {
  it("no logged expense, no days", async () => {
    const f = await family();
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("counts the day in the household's time zone, not UTC", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Leo");
    const b = await f.spend(f.actor, "Pix Leo");
    await f.stamp(a.id, "2026-12-05T01:30:00Z"); // 22h30 de 04/12 em São Paulo
    await f.stamp(b.id, "2026-12-05T03:30:00Z"); // 00h30 de 05/12 em São Paulo
    expect((await f.days(f.actor)).sort()).toEqual([
      "2026-12-04",
      "2026-12-05",
    ]);
  });

  it("several expenses on the same day count once", async () => {
    const f = await family();
    await f.spend(f.actor, "Pix Leo");
    await f.spend(f.actor, "Pix Leo");
    expect(await f.days(f.actor)).toHaveLength(1);
  });

  it("each person has their own streak: one person's expense doesn't count for another", async () => {
    const f = await family();
    await f.spend(f.anaActor, "Pix Ana");
    expect(await f.days(f.actor)).toEqual([]);
    expect(await f.days(f.anaActor)).toHaveLength(1);
  });

  it("a deleted expense doesn't count", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Leo");
    await deleteExpense(ctx.db, f.actor, a.id);
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("an imported expense doesn't count (otherwise a file would make a streak)", async () => {
    const f = await family();
    const text = `${SHEET_HEADER.join(";")}\n05/12/2026;Alimentação;Nós;Mercado;45,00;Pix Leo`;
    const r = await importSheet(ctx.db, f.actor, {
      text,
      family: true,
      categoryLabels: messagesFor("pt-BR").categories as Record<string, string>,
    });
    expect(r).toMatchObject({ ok: true });
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("ignores what was logged more than a year ago", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Leo");
    await f.stamp(a.id, "2020-01-01T12:00:00Z");
    expect(await f.days(f.actor)).toEqual([]);
  });
});
