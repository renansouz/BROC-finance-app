import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { validate } from "uuid";
import type * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Roda fn numa transação como o papel broc_app, com a casa definida só para essa
// transação (set_config com local = true). O RLS das tabelas usa esse valor.
// Sem casa definida, o app não enxerga nenhuma linha.
export async function withWorkspace<T>(
  db: Db,
  workspaceId: string,
  fn: (tx: Tx) => Promise<T>,
  memberId?: string,
): Promise<T> {
  if (!validate(workspaceId)) {
    throw new RangeError("withWorkspace espera o id da casa como UUID");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(
      sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
    );
    // Quem está agindo: o gatilho da auditoria grava isso em cada linha que mudar.
    if (memberId) {
      if (!validate(memberId)) {
        throw new RangeError("withWorkspace espera o id do membro como UUID");
      }
      await tx.execute(
        sql`select set_config('app.member_id', ${memberId}, true)`,
      );
    }
    return fn(tx);
  });
}

// O mesmo, em nome de uma pessoa da casa (G3-02).
export function withActor<T>(
  db: Db,
  actor: { workspaceId: string; memberId: string },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return withWorkspace(db, actor.workspaceId, fn, actor.memberId);
}
