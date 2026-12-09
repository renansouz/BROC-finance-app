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

// Insert-only change log, written by the audit_* triggers (not app code).
// bigserial id because order matters. No FK to workspaces so history survives deletes.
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
