import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  addCategory,
  CategoryError,
  removeCategory,
  renameCategory,
} from "@/domain/categories/service";
import {
  createFirstHouse,
  listCategories,
  listPeople,
} from "@/domain/households/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

async function house() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa",
    displayName: "Renan",
    kind: "family",
  });
  const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
    listPeople(tx),
  );
  const actor = { workspaceId, memberId: people[0]?.memberId ?? "" };
  const list = () =>
    withWorkspace(ctx.db, workspaceId, (tx) => listCategories(tx));
  return { actor, list };
}

const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => (e instanceof CategoryError ? e.code : String(e)),
  );

describe("categorias da casa (E13)", () => {
  it("cria uma categoria própria, sem espaços sobrando, e ela aparece na lista", async () => {
    const h = await house();
    const { id } = await addCategory(ctx.db, h.actor, "  Pets  ");
    const found = (await h.list()).find((c) => c.id === id);
    expect(found).toMatchObject({ name: "Pets", systemKey: null });
  });

  it("recusa nome vazio ou com mais de 30 caracteres", async () => {
    const h = await house();
    expect(await code(addCategory(ctx.db, h.actor, "   "))).toBe(
      "invalid_name",
    );
    expect(await code(addCategory(ctx.db, h.actor, "x".repeat(31)))).toBe(
      "invalid_name",
    );
  });

  it("recusa nome repetido, sem ligar para maiúscula ou acento, e nome de categoria padrão", async () => {
    const h = await house();
    await addCategory(ctx.db, h.actor, "Pets");
    expect(await code(addCategory(ctx.db, h.actor, "pets"))).toBe("name_taken");
    await addCategory(ctx.db, h.actor, "Café");
    expect(await code(addCategory(ctx.db, h.actor, "CAFE"))).toBe("name_taken");
    expect(await code(addCategory(ctx.db, h.actor, "lazer", ["Lazer"]))).toBe(
      "name_taken",
    );
  });

  it("renomeia só categoria própria; a padrão não muda de nome", async () => {
    const h = await house();
    const { id } = await addCategory(ctx.db, h.actor, "Pets");
    await renameCategory(ctx.db, h.actor, id, "Bichos");
    expect((await h.list()).find((c) => c.id === id)?.name).toBe("Bichos");
    const food = (await h.list()).find((c) => c.systemKey === "food");
    expect(
      await code(renameCategory(ctx.db, h.actor, food?.id ?? "", "X")),
    ).toBe("not_custom");
  });

  it("renomear para o próprio nome (só mudando a maiúscula) é permitido", async () => {
    const h = await house();
    const { id } = await addCategory(ctx.db, h.actor, "pets");
    await renameCategory(ctx.db, h.actor, id, "Pets");
    expect((await h.list()).find((c) => c.id === id)?.name).toBe("Pets");
  });

  it("remover tira da lista (exclusão lógica) e libera o nome", async () => {
    const h = await house();
    const { id } = await addCategory(ctx.db, h.actor, "Pets");
    await removeCategory(ctx.db, h.actor, id);
    expect((await h.list()).some((c) => c.id === id)).toBe(false);
    await addCategory(ctx.db, h.actor, "Pets");
  });

  it("dá para remover categoria padrão, mas nunca a última", async () => {
    const h = await house();
    const all = await h.list();
    for (const c of all.slice(0, -1)) {
      await removeCategory(ctx.db, h.actor, c.id);
    }
    const last = all.at(-1);
    expect(await code(removeCategory(ctx.db, h.actor, last?.id ?? ""))).toBe(
      "last_category",
    );
    expect(await h.list()).toHaveLength(1);
  });

  it("no máximo 30 categorias ativas", async () => {
    const h = await house();
    const have = (await h.list()).length;
    for (let i = 0; i < 30 - have; i++) {
      await addCategory(ctx.db, h.actor, `Cat ${i}`);
    }
    expect(await code(addCategory(ctx.db, h.actor, "A mais"))).toBe("too_many");
  });

  it("uma casa não mexe nas categorias de outra", async () => {
    const a = await house();
    const b = await house();
    const mine = await addCategory(ctx.db, a.actor, "Minha");
    expect(
      await code(renameCategory(ctx.db, b.actor, mine.id, "Roubada")),
    ).toBe("category_not_found");
    expect(await code(removeCategory(ctx.db, b.actor, mine.id))).toBe(
      "category_not_found",
    );
    expect((await a.list()).find((c) => c.id === mine.id)?.name).toBe("Minha");
  });
});
