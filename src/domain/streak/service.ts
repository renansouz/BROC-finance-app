import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { transactions } from "@/db/schema";
import type { Tx } from "@/db/with-workspace";

// Janela de leitura: sequência maior que um ano não muda o que a tela mostra.
const WINDOW_DAYS = 400;

// Dias (no fuso da casa) em que esta pessoa anotou ao menos um gasto à mão. Fora:
// gasto excluído e gasto de planilha importada (um arquivo não é hábito).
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
