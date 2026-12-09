import { sql } from "drizzle-orm";
import { validate } from "uuid";
import type { Db, Tx } from "./with-workspace";

// Runs fn as broc_app with app.user_id set for this transaction only.
// Only the members and workspaces policies read it.
export async function withUser<T>(
  db: Db,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!validate(userId)) {
    throw new RangeError("withUser expects a user UUID");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}
