import { bigint, timestamp, uuid } from "drizzle-orm/pg-core";

// UUID v7 from the app (lib/ids.ts). No DB default, so a missing id is a type error.
export const pk = () => uuid("id").primaryKey();

// Money in minor units, as a safe integer.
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

// Soft delete.
export const softDelete = () => ({
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
