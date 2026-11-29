import { and, eq, isNull } from "drizzle-orm";
import { members, workspaces } from "@/db/schema";
import type { Tx } from "@/db/with-workspace";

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
