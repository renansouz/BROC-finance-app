import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { validate } from "uuid";
import type * as schema from "@/core/db/schema";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Runs fn as broc_app with the household set for this transaction only.
// RLS reads it. Without it, nothing is visible.
export async function withWorkspace<T>(
  db: Db,
  workspaceId: string,
  fn: (tx: Tx) => Promise<T>,
  memberId?: string,
): Promise<T> {
  if (!validate(workspaceId)) {
    throw new RangeError("withWorkspace expects a workspace UUID");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(
      sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
    );
    // The audit trigger records this as the actor.
    if (memberId) {
      if (!validate(memberId)) {
        throw new RangeError("withWorkspace expects a member UUID");
      }
      await tx.execute(
        sql`select set_config('app.member_id', ${memberId}, true)`,
      );
    }
    return fn(tx);
  });
}

export function withActor<T>(
  db: Db,
  actor: { workspaceId: string; memberId: string },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return withWorkspace(db, actor.workspaceId, fn, actor.memberId);
}
