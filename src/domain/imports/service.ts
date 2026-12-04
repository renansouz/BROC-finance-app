import { createHash } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { importBatches, transactions } from "@/db/schema";
import { type Db, type Tx, withWorkspace } from "@/db/with-workspace";
import { ExpenseError, recordExpenseIn } from "@/domain/expenses/service";
import { listCategories, listPeople } from "@/domain/households/service";
import { LedgerError } from "@/domain/ledger/service";
import { listMyPaymentMethods } from "@/domain/payments/service";
import { newId } from "@/lib/ids";
import {
  type CheckContext,
  checkRows,
  norm,
  type RowError,
  readSheet,
  type SheetError,
} from "./sheet";

// Gravar a planilha (E10). Tudo ou nada: se qualquer linha falha, nada é gravado.
// Cada linha passa pelas mesmas regras de um gasto anotado à mão (recordExpenseIn),
// em nome de quem importa e só com os meios de pagamento dele.

type Actor = { workspaceId: string; memberId: string };

export type ImportResult =
  | { ok: true; batchId: string; imported: number; totalMinor: number }
  | { ok: false; reason: "sheet"; error: SheetError; line?: number }
  | { ok: false; reason: "rows"; errors: RowError[] }
  | { ok: false; reason: "rules"; line: number }
  | { ok: false; reason: "duplicate" };

export class ImportError extends Error {
  constructor(readonly code: "batch_not_found") {
    super(code);
    this.name = "ImportError";
  }
}

class RowRejected extends Error {
  constructor(readonly line: number) {
    super("row_rejected");
  }
}

// O mesmo conteúdo dá o mesmo hash, mesmo com outra quebra de linha ou BOM.
function hashOf(text: string) {
  const canon = text.replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();
  return createHash("sha256").update(canon).digest("hex");
}

async function contextFor(
  tx: Tx,
  actor: Actor,
  family: boolean,
  labels: Record<string, string>,
): Promise<CheckContext> {
  const [cats, people, methods] = await Promise.all([
    listCategories(tx),
    listPeople(tx),
    listMyPaymentMethods(tx, actor.memberId),
  ]);
  const categories = new Map<string, string>();
  for (const c of cats) {
    const label = c.systemKey ? labels[c.systemKey] : c.name;
    if (label) categories.set(norm(label), c.id);
  }
  return {
    family,
    me: actor.memberId,
    categories,
    people: new Map(people.map((p) => [norm(p.displayName), p.memberId])),
    methods: new Map(methods.map((m) => [norm(m.name), m.instrumentId])),
  };
}

export async function importSheet(
  db: Db,
  actor: Actor,
  input: {
    text: string;
    family: boolean;
    categoryLabels: Record<string, string>;
  },
): Promise<ImportResult> {
  const sheet = readSheet(input.text);
  if (!sheet.ok)
    return { ok: false, reason: "sheet", error: sheet.error, line: sheet.line };
  const fileHash = hashOf(input.text);
  try {
    return await withWorkspace(db, actor.workspaceId, async (tx) => {
      const ctx = await contextFor(
        tx,
        actor,
        input.family,
        input.categoryLabels,
      );
      const checked = checkRows(sheet.rows, ctx);
      if (!checked.ok)
        return { ok: false, reason: "rows", errors: checked.errors } as const;
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`import:${fileHash}`}, 0))`,
      );
      const [same] = await tx
        .select({ id: importBatches.id })
        .from(importBatches)
        .where(
          and(
            eq(importBatches.fileHash, fileHash),
            isNull(importBatches.undoneAt),
          ),
        )
        .limit(1);
      if (same) return { ok: false, reason: "duplicate" } as const;
      const totalMinor = checked.items.reduce((s, i) => s + i.amountMinor, 0);
      const batchId = newId();
      await tx.insert(importBatches).values({
        id: batchId,
        workspaceId: actor.workspaceId,
        createdByMemberId: actor.memberId,
        fileHash,
        rowCount: checked.items.length,
        totalMinor,
      });
      for (const item of checked.items) {
        try {
          const { id } = await recordExpenseIn(tx, actor, {
            amountMinor: item.amountMinor,
            categoryId: item.categoryId,
            instrumentId: item.instrumentId,
            belongsTo: item.belongsTo,
            purchaseDate: item.purchaseDate,
            description: item.description,
            installments: 1,
            key: newId(),
          });
          await tx
            .update(transactions)
            .set({ importBatchId: batchId })
            .where(eq(transactions.id, id));
        } catch (err) {
          if (err instanceof ExpenseError || err instanceof LedgerError)
            throw new RowRejected(item.line);
          throw err;
        }
      }
      return {
        ok: true,
        batchId,
        imported: checked.items.length,
        totalMinor,
      } as const;
    });
  } catch (err) {
    if (err instanceof RowRejected)
      return { ok: false, reason: "rules", line: err.line };
    throw err;
  }
}

// Os últimos lotes de quem importou, ainda valendo.
export async function listImports(tx: Tx, memberId: string, limit = 5) {
  return tx
    .select({
      id: importBatches.id,
      rowCount: importBatches.rowCount,
      totalMinor: importBatches.totalMinor,
      createdAt: importBatches.createdAt,
    })
    .from(importBatches)
    .where(
      and(
        eq(importBatches.createdByMemberId, memberId),
        isNull(importBatches.undoneAt),
      ),
    )
    .orderBy(desc(importBatches.createdAt), desc(importBatches.id))
    .limit(limit);
}

// Desfazer o lote inteiro: os lançamentos ficam como excluídos (nada some de verdade).
export async function undoImport(db: Db, actor: Actor, batchId: string) {
  if (!validate(batchId)) throw new ImportError("batch_not_found");
  await withWorkspace(db, actor.workspaceId, async (tx) => {
    const done = await tx
      .update(importBatches)
      .set({ undoneAt: new Date() })
      .where(
        and(
          eq(importBatches.id, batchId),
          eq(importBatches.createdByMemberId, actor.memberId),
          isNull(importBatches.undoneAt),
        ),
      )
      .returning({ id: importBatches.id });
    if (done.length === 0) throw new ImportError("batch_not_found");
    await tx
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(transactions.importBatchId, batchId),
          isNull(transactions.deletedAt),
        ),
      );
  });
}
