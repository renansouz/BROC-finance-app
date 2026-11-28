import { bigint, timestamp, uuid } from "drizzle-orm/pg-core";

// UUID v7 gerado na aplicação (src/lib/ids.ts). O banco não tem valor padrão:
// esquecer de gerar o id vira erro de tipo, não uma linha com id estranho.
export const pk = () => uuid("id").primaryKey();

// Dinheiro: menor unidade da moeda, inteiro seguro (FR-01).
export const money = (name: string) =>
  bigint(name, { mode: "number" }).notNull();

export const auditColumns = () => ({
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Exclusão lógica (FR-28).
export const softDelete = () => ({
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
