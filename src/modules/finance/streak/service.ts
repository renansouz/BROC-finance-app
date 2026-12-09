import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { transactions } from "@/core/db/schema";
import type { Tx } from "@/core/db/with-workspace";

const WINDOW_DAYS = 400;

// Days with at least one manual expense. Deleted and imported ones don't count.
export async function recordingDays(
  tx: Tx,
  memberId: string,
  timezone: string,
): Promise<string[]> {
  const day = sql<string>`to_char((${transactions.createdAt} at time zone ${timezone})::date, 'YYYY-MM-DD')`;
  const rows = await tx
    .selectDistinct({ day })
    .from(transactions)
    .where(
      and(
        eq(transactions.registeredByMemberId, memberId),
        eq(transactions.kind, "expense"),
        isNull(transactions.deletedAt),
        isNull(transactions.importBatchId),
        gt(
          transactions.createdAt,
          sql`now() - make_interval(days => ${WINDOW_DAYS})`,
        ),
      ),
    );
  return rows.map((r) => r.day);
}
