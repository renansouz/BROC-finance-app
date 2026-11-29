import { and, eq, isNull } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import { holders, members, workspaces } from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { newId } from "@/lib/ids";

const createHouseInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(60),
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
  const memberId = newId();
  const holderId = newId();
  await withWorkspace(db, workspaceId, async (tx) => {
    await tx.insert(workspaces).values({ id: workspaceId, name: input.name });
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
  });
  return { workspaceId, memberId, holderId };
}

// As casas ativas da pessoa que está em withUser, com o papel dela em cada uma.
// O RLS já limita ao que ela pode ver; os filtros abaixo tiram o que foi apagado.
export async function listMyHouses(tx: Tx) {
  return tx
    .select({
      workspaceId: workspaces.id,
      name: workspaces.name,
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
