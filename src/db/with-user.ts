import { sql } from "drizzle-orm";
import { validate } from "uuid";
import type { Db, Tx } from "./with-workspace";

// Roda fn numa transação como o papel broc_app, com o usuário da sessão definido só
// para essa transação. Serve para achar as casas da pessoa no login: as políticas de
// leitura de members e workspaces usam app.user_id. Nenhuma outra tabela se abre.
export async function withUser<T>(
  db: Db,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!validate(userId)) {
    throw new RangeError("withUser espera o id do usuário como UUID");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}
