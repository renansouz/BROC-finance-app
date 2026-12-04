import { and, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { holders, members, workspaces } from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { newId } from "@/lib/ids";

const createHouseInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(60),
  kind: z.enum(["individual", "family"]).default("family"),
});

// Cria a casa, quem a criou como dono e o portador dele, numa transação só.
// Usa withWorkspace com o id da casa nova: as políticas de isolamento já permitem
// gravar exatamente essa casa e nenhuma outra. O userId vem da sessão; o banco ainda
// não confere que ele existe (a chave estrangeira de members.user_id é a F2-09).
export async function createHouse(db: Db, userId: string, raw: unknown) {
  if (!validate(userId)) {
    throw new RangeError("createHouse espera o id do usuário como UUID");
  }
  const input = createHouseInput.parse(raw);
  const workspaceId = newId();
  return withWorkspace(db, workspaceId, (tx) =>
    insertHouse(tx, workspaceId, userId, input),
  );
}

type HouseInput = z.infer<typeof createHouseInput>;

// Grava casa, dono e portador. Quem chama já abriu a transação com app.workspace_id.
async function insertHouse(
  tx: Tx,
  workspaceId: string,
  userId: string,
  input: HouseInput,
) {
  const memberId = newId();
  const holderId = newId();
  await tx
    .insert(workspaces)
    .values({ id: workspaceId, name: input.name, kind: input.kind });
  await tx.insert(members).values({
    id: memberId,
    workspaceId,
    userId,
    role: "owner",
    displayName: input.displayName,
  });
  await tx.insert(holders).values({
    id: holderId,
    workspaceId,
    memberId,
    name: input.displayName,
  });
  return { workspaceId, memberId, holderId };
}

// Cadastro: cria a casa só se a pessoa ainda não tem nenhuma. Clique duplo, duas abas
// ou rede lenta reenviando o formulário caem na mesma casa. Uma trava de transação
// por usuário (pg_advisory_xact_lock) faz a segunda chamada esperar a primeira
// terminar; depois disso ela já enxerga a casa criada e não cria outra.
export async function createFirstHouse(db: Db, userId: string, raw: unknown) {
  if (!validate(userId)) {
    throw new RangeError("createFirstHouse espera o id do usuário como UUID");
  }
  const input = createHouseInput.parse(raw);
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    );
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    const [existing] = await listMyHouses(tx);
    if (existing) {
      return { workspaceId: existing.workspaceId, created: false as const };
    }
    const workspaceId = newId();
    await tx.execute(
      sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
    );
    await insertHouse(tx, workspaceId, userId, input);
    return { workspaceId, created: true as const };
  });
}

// As casas ativas da pessoa que está em withUser, com o papel dela em cada uma.
// O RLS já limita ao que ela pode ver; os filtros abaixo tiram o que foi apagado.
export async function listMyHouses(tx: Tx) {
  return tx
    .select({
      workspaceId: workspaces.id,
      name: workspaces.name,
      kind: workspaces.kind,
      locale: workspaces.locale,
      currency: workspaces.currency,
      timezone: workspaces.timezone,
      memberId: members.id,
      role: members.role,
      displayName: members.displayName,
    })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(and(isNull(members.deletedAt), isNull(workspaces.deletedAt)))
    .orderBy(workspaces.name, workspaces.id);
}
