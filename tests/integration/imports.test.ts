import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import { listMonth } from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  listPeople,
} from "@/domain/households/service";
import { importSheet, listImports, undoImport } from "@/domain/imports/service";
import { SHEET_HEADER } from "@/domain/imports/sheet";
import { createPaymentMethods } from "@/domain/payments/service";
import { getMessages } from "@/i18n";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

const H = SHEET_HEADER.join(";");
const labels = getMessages().categories as Record<string, string>;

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
  const actor = { workspaceId, memberId: renan.memberId };
  const nicoleActor = { workspaceId, memberId: nicole.memberId };
  const run = (text: string, who = actor) =>
    importSheet(ctx.db, who, { text, family: true, categoryLabels: labels });
  const month = (m: string) => read((tx) => listMonth(tx, m));
  const batches = (who = actor) => read((tx) => listImports(tx, who.memberId));
  return { workspaceId, actor, nicoleActor, run, month, batches };
}

const GOOD = `${H}
05/12/2026;Alimentação;Nós;Mercado;120,50;Pix Renan
06/12/2026;Lazer;Nicole;Cinema;45,00;Pix Renan
07/11/2026;Moradia;Renan;Aluguel;1.500,00;Pix Renan`;

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("importar planilha no padrão do BROC (E10)", () => {
  it("grava todas as linhas, cada uma no mês certo, e registra o lote", async () => {
    const f = await family();
    const r = await f.run(GOOD);
    expect(r).toMatchObject({ ok: true, imported: 3, totalMinor: 166_550 });
    expect((await f.month("2026-12")).totalMinor).toBe(16_550);
    expect((await f.month("2026-11")).totalMinor).toBe(150_000);
    const [b] = await f.batches();
    expect(b).toMatchObject({ rowCount: 3, totalMinor: 166_550 });
  });

  it("tudo ou nada: uma linha errada derruba o arquivo inteiro e não grava nada", async () => {
    const f = await family();
    const bad = `${GOOD}\n08/12/2026;Inventada;Nós;X;10,00;Pix Renan`;
    const r = await f.run(bad);
    expect(r).toMatchObject({
      ok: false,
      reason: "rows",
      errors: [{ line: 5, field: "category" }],
    });
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    expect(await f.batches()).toEqual([]);
  });

  it("fora do padrão: recusa com o motivo e não grava", async () => {
    const f = await family();
    const swapped =
      "Categoria;Data;Pessoa;Descrição;Valor;Meio\nLazer;05/12/2026;Nós;x;1,00;Pix Renan";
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

  it("só aceita os meios de pagamento de quem importa", async () => {
    const f = await family();
    const r = await f.run(`${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;Pix Nicole`);
    expect(r).toMatchObject({
      ok: false,
      reason: "rows",
      errors: [{ line: 2, field: "method" }],
    });
    const ok = await f.run(
      `${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;Pix Nicole`,
      f.nicoleActor,
    );
    expect(ok).toMatchObject({ ok: true, imported: 1 });
  });

  it("as regras do VR valem na importação: VR fora de alimentação recusa o arquivo", async () => {
    const f = await family();
    const r = await f.run(`${H}\n05/12/2026;Lazer;Nós;Cinema;45,00;VR Renan`);
    expect(r).toEqual({ ok: false, reason: "rules", line: 2 });
    expect(await f.batches()).toEqual([]);
    const food = await f.run(
      `${H}\n05/12/2026;Alimentação;Nós;Mercado;45,00;VR Renan`,
    );
    expect(food).toMatchObject({ ok: true, imported: 1 });
  });

  it("o mesmo arquivo não entra duas vezes, mesmo com outra quebra de linha", async () => {
    const f = await family();
    expect(await f.run(GOOD)).toMatchObject({ ok: true });
    expect(await f.run(GOOD.replaceAll("\n", "\r\n"))).toEqual({
      ok: false,
      reason: "duplicate",
    });
    expect((await f.month("2026-12")).totalMinor).toBe(16_550);
  });

  it("desfazer apaga o lote inteiro e libera subir o arquivo de novo", async () => {
    const f = await family();
    const first = await f.run(GOOD);
    if (!first.ok) throw new Error("importar");
    await undoImport(ctx.db, f.actor, first.batchId);
    expect((await f.month("2026-12")).totalMinor).toBe(0);
    expect((await f.month("2026-11")).totalMinor).toBe(0);
    expect(await f.batches()).toEqual([]);
    expect(await f.run(GOOD)).toMatchObject({ ok: true, imported: 3 });
  });

  it("só quem importou desfaz, e só dentro da própria casa", async () => {
    const f = await family();
    const g = await family();
    const r = await f.run(GOOD);
    if (!r.ok) throw new Error("importar");
    expect(await codeOf(undoImport(ctx.db, f.nicoleActor, r.batchId))).toBe(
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

  it("desfazer duas vezes dá erro na segunda", async () => {
    const f = await family();
    const r = await f.run(GOOD);
    if (!r.ok) throw new Error("importar");
    await undoImport(ctx.db, f.actor, r.batchId);
    expect(await codeOf(undoImport(ctx.db, f.actor, r.batchId))).toBe(
      "batch_not_found",
    );
  });
});
