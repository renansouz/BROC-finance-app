import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { categories } from "@/db/schema";
import { type Db, type Tx, withActor } from "@/db/with-workspace";
import { newId } from "@/lib/ids";

export type CategoryErrorCode =
  | "invalid_name"
  | "name_taken"
  | "too_many"
  | "not_custom"
  | "last_category"
  | "category_not_found";

export class CategoryError extends Error {
  constructor(readonly code: CategoryErrorCode) {
    super(code);
    this.name = "CategoryError";
  }
}

export const MAX_CATEGORIES = 30;
export const MAX_CATEGORY_NAME = 30;

type Actor = { workspaceId: string; memberId: string };

const nameSchema = z.string().trim().min(1).max(MAX_CATEGORY_NAME);

// "Café", "cafe" e "CAFÉ" são o mesmo nome.
function same(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}

function parseName(raw: string) {
  const r = nameSchema.safeParse(raw);
  if (!r.success) throw new CategoryError("invalid_name");
  return r.data;
}

// Duas mudanças ao mesmo tempo na mesma casa esperam uma à outra: o limite e a regra
// da última categoria dependem de contar, e contar sem trava deixaria as duas passarem.
async function lock(tx: Tx, workspaceId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`categories:${workspaceId}`}, 0))`,
  );
}

async function activeCustom(tx: Tx) {
  return tx
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(isNull(categories.deletedAt), isNotNull(categories.name)));
}

// `reserved`: os nomes das categorias padrão no idioma da casa, que não ficam no banco.
export async function addCategory(
  db: Db,
  actor: Actor,
  rawName: string,
  reserved: readonly string[] = [],
): Promise<{ id: string }> {
  const name = parseName(rawName);
  return withActor(db, actor, async (tx) => {
    await lock(tx, actor.workspaceId);
    const custom = await activeCustom(tx);
    const [{ n } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(categories)
      .where(isNull(categories.deletedAt));
    if (n >= MAX_CATEGORIES) throw new CategoryError("too_many");
    const taken = new Set(
      [...reserved, ...custom.map((c) => c.name ?? "")].map(same),
    );
    if (taken.has(same(name))) throw new CategoryError("name_taken");
    const id = newId();
    await tx
      .insert(categories)
      .values({ id, workspaceId: actor.workspaceId, name });
    return { id };
  });
}

export async function renameCategory(
  db: Db,
  actor: Actor,
  id: string,
  rawName: string,
  reserved: readonly string[] = [],
): Promise<void> {
  const name = parseName(rawName);
  await withActor(db, actor, async (tx) => {
    await lock(tx, actor.workspaceId);
    const [row] = await tx
      .select({ id: categories.id, systemKey: categories.systemKey })
      .from(categories)
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)));
    if (!row) throw new CategoryError("category_not_found");
    if (row.systemKey !== null) throw new CategoryError("not_custom");
    const others = (await activeCustom(tx)).filter((c) => c.id !== id);
    const taken = new Set(
      [...reserved, ...others.map((c) => c.name ?? "")].map(same),
    );
    if (taken.has(same(name))) throw new CategoryError("name_taken");
    await tx.update(categories).set({ name }).where(eq(categories.id, id));
  });
}

// Remover não apaga: os gastos antigos continuam com o nome que tinham. Só some das
// listas de escolha. Nunca fica a casa sem nenhuma categoria.
export async function removeCategory(
  db: Db,
  actor: Actor,
  id: string,
): Promise<void> {
  await withActor(db, actor, async (tx) => {
    await lock(tx, actor.workspaceId);
    const active = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(isNull(categories.deletedAt));
    if (!active.some((c) => c.id === id)) {
      throw new CategoryError("category_not_found");
    }
    if (active.length <= 1) throw new CategoryError("last_category");
    await tx
      .update(categories)
      .set({ deletedAt: sql`now()` })
      .where(eq(categories.id, id));
  });
}
