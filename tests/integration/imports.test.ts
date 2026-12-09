import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listPeople,
} from "@/core/households/service";
import { messagesFor } from "@/core/i18n";
import { newId } from "@/lib/ids";
import { listMonth } from "@/modules/finance/expenses/service";
import {
  importSheet,
  listImports,
  undoImport,
} from "@/modules/finance/imports/service";
import { SHEET_HEADER } from "@/modules/finance/imports/sheet";
import { createPaymentMethods } from "@/modules/finance/payments/service";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

const H = SHEET_HEADER.join(";");
const labels = messagesFor("pt-BR").categories as Record<string, string>;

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
  const actor = { workspaceId, memberId: leo.memberId };
  const anaActor = { workspaceId, memberId: ana.memberId };
  const run = (text: string, who = actor) =>
    importSheet(ctx.db, who, { text, family: true, categoryLabels: labels });
  const month = (m: string) => read((tx) => listMonth(tx, m));
  const batches = (who = actor) => read((tx) => listImports(tx, who.memberId));
  return { workspaceId, actor, anaActor, run, month, batches };
}

const GOOD = `${H}
05/12/2026;Alimentação;Nós;Mercado;120,50;Pix Leo
06/12/2026;Lazer;Ana;Cinema;45,00;Pix Leo
07/11/2026;Moradia;Leo;Aluguel;1.500,00;Pix Leo`;

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("import a sheet in the BROC format", () => {
  it("saves every row, each in the right month, and records the batch", async () => {
    const f = await family();
    const r = await f.run(GOOD);
    expect(r).toMatchObject({ ok: true, imported: 3, totalMinor: 166_550 });
    expect((await f.month("2026-12")).totalMinor).toBe(16_550);
    expect((await f.month("2026-11")).totalMinor).toBe(150_000);
    const [b] = await f.batches();
    expect(b).toMatchObject({ rowCount: 3, totalMinor: 166_550 });
  });

  it("all or nothing: one bad row fails the whole file and nothing is saved", async () => {
    const f = await family();
    const bad = `${GOOD}\n08/12/2026;Inventada;Nós;X;10,00;Pix Leo`;
    const r = await f.run(bad);
    expect(r).toMatchObject({
      ok: false,
      reason: "rows",
      errors: [{ line: 5, field: "category" }],
    });
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    expect(await f.batches()).toEqual([]);
  });

  it("off format: rejects with a reason and saves nothing", async () => {
    const f = await family();
    const swapped =
      "Categoria;Data;Pessoa;Descrição;Valor;Meio\nLazer;05/12/2026;Nós;x;1,00;Pix Leo";
    expect(await f.run(swapped)).toEqual({
      ok: false,
      reason: "sheet",
      error: "header",
    });
    expect(await f.run("")).toEqual({
      ok: false,
      reason: "sheet",
      error: "empty",
    });
    expect((await f.month("2026-12")).totalMinor).toBe(0);
  });

  it("only accepts the importer's payment methods", async () => {
    const f = await family();
    const r = await f.run(`${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;Pix Ana`);
    expect(r).toMatchObject({
      ok: false,
      reason: "rows",
      errors: [{ line: 2, field: "method" }],
    });
    const ok = await f.run(
      `${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;Pix Ana`,
      f.anaActor,
    );
    expect(ok).toMatchObject({ ok: true, imported: 1 });
  });

  it("VR accepts any category on import", async () => {
    const f = await family();
    const r = await f.run(`${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;VR Leo`);
    expect(r).toMatchObject({ ok: true, imported: 1 });
  });

  it("the same file doesn't get in twice, even with other line endings", async () => {
    const f = await family();
    expect(await f.run(GOOD)).toMatchObject({ ok: true });
    expect(await f.run(GOOD.replaceAll("\n", "\r\n"))).toEqual({
      ok: false,
      reason: "duplicate",
    });
    expect((await f.month("2026-12")).totalMinor).toBe(16_550);
  });

  it("undo removes the whole batch and allows uploading the file again", async () => {
    const f = await family();
    const first = await f.run(GOOD);
    if (!first.ok) throw new Error("importar");
    await undoImport(ctx.db, f.actor, first.batchId);
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    expect((await f.month("2026-11")).totalMinor).toBe(0);
    expect(await f.batches()).toEqual([]);
    expect(await f.run(GOOD)).toMatchObject({ ok: true, imported: 3 });
  });

  it("only the importer can undo, and only inside their household", async () => {
    const f = await family();
    const g = await family();
    const r = await f.run(GOOD);
    if (!r.ok) throw new Error("importar");
    expect(await codeOf(undoImport(ctx.db, f.anaActor, r.batchId))).toBe(
      "batch_not_found",
    );
    expect(await codeOf(undoImport(ctx.db, g.actor, r.batchId))).toBe(
      "batch_not_found",
    );
    expect(await codeOf(undoImport(ctx.db, f.actor, "x"))).toBe(
      "batch_not_found",
    );
    expect((await f.month("2026-12")).totalMinor).toBe(16_550);
  });

  it("undoing twice fails the second time", async () => {
    const f = await family();
    const r = await f.run(GOOD);
    if (!r.ok) throw new Error("importar");
    await undoImport(ctx.db, f.actor, r.batchId);
    expect(await codeOf(undoImport(ctx.db, f.actor, r.batchId))).toBe(
      "batch_not_found",
    );
  });
});
