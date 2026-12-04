import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Histórico de alterações (FR-28). Só aceita INSERT: o papel broc_app não tem UPDATE nem
// DELETE e um gatilho barra até o dono do banco. Os registros são gravados pelos gatilhos
// audit_* (migração 0005), nunca pelo código do app. O id é um contador do banco porque
// num log o que importa é a ordem. Sem chave estrangeira para a casa, para o histórico
// sobreviver a apagamentos.
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    workspaceId: uuid("workspace_id").notNull(),
    tableName: text("table_name").notNull(),
    rowId: text("row_id").notNull(),
    operation: text("operation").notNull(),
    oldData: jsonb("old_data"),
    newData: jsonb("new_data"),
    // Quem mudou (membro da casa). Vazio quando a mudança não veio de uma pessoa logada.
    actorMemberId: uuid("actor_member_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_log_row_idx").on(t.workspaceId, t.tableName, t.rowId),
    check(
      "audit_log_operation_check",
      sql`${t.operation} in ('INSERT', 'UPDATE', 'DELETE')`,
    ),
  ],
);
