import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import { deleteExpense, recordExpense } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import { importSheet } from "@/domain/imports/service";
import { SHEET_HEADER } from "@/domain/imports/sheet";
import {
  createPaymentMethods,
  listPaymentMethods,
} from "@/domain/payments/service";
import { recordingDays } from "@/domain/streak/service";
import { messagesFor } from "@/i18n";
import { newId } from "@/lib/ids";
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
  for (const [who, name] of [
    [renan, "Pix Renan"],
    [nicole, "Pix Nicole"],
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
  const actor = { workspaceId, memberId: renan.memberId };
  const nicoleActor = { workspaceId, memberId: nicole.memberId };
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
  // Troca o instante em que o gasto foi anotado, para simular outros dias.
  const stamp = (id: string, iso: string) =>
    ctx.db.execute(
      sql`update transactions set created_at = ${iso}::timestamptz where id = ${id}`,
    );
  return { workspaceId, actor, nicoleActor, spend, days, stamp, read };
}

describe("dias em que a pessoa anotou (F5-13)", () => {
  it("sem gasto anotado, não há dias", async () => {
    const f = await family();
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("conta o dia no fuso da casa, não o de UTC", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Renan");
    const b = await f.spend(f.actor, "Pix Renan");
    await f.stamp(a.id, "2026-12-05T01:30:00Z"); // 22h30 de 04/12 em São Paulo
    await f.stamp(b.id, "2026-12-05T03:30:00Z"); // 00h30 de 05/12 em São Paulo
    expect((await f.days(f.actor)).sort()).toEqual([
      "2026-12-04",
      "2026-12-05",
    ]);
  });

  it("vários gastos no mesmo dia contam um dia só", async () => {
    const f = await family();
    await f.spend(f.actor, "Pix Renan");
    await f.spend(f.actor, "Pix Renan");
    expect(await f.days(f.actor)).toHaveLength(1);
  });

  it("cada pessoa tem a sua sequência: o gasto da Nicole não conta para o Renan", async () => {
    const f = await family();
    await f.spend(f.nicoleActor, "Pix Nicole");
    expect(await f.days(f.actor)).toEqual([]);
    expect(await f.days(f.nicoleActor)).toHaveLength(1);
  });

  it("gasto excluído não conta", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Renan");
    await deleteExpense(ctx.db, f.actor, a.id);
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("gasto vindo de planilha importada não conta (senão um arquivo faria sequência)", async () => {
    const f = await family();
    const text = `${SHEET_HEADER.join(";")}\n05/12/2026;Alimentação;Nós;Mercado;45,00;Pix Renan`;
    const r = await importSheet(ctx.db, f.actor, {
      text,
      family: true,
      categoryLabels: messagesFor("pt-BR").categories as Record<string, string>,
    });
    expect(r).toMatchObject({ ok: true });
    expect(await f.days(f.actor)).toEqual([]);
  });

  it("ignora o que foi anotado há mais de um ano", async () => {
    const f = await family();
    const a = await f.spend(f.actor, "Pix Renan");
    await f.stamp(a.id, "2020-01-01T12:00:00Z");
    expect(await f.days(f.actor)).toEqual([]);
  });
});
