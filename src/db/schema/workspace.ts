import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "./auth";
import { auditColumns, pk, softDelete } from "./columns";
import { memberRoleEnum, workspaceKindEnum } from "./enums";

// Idioma, país, moeda e fuso são coisas separadas e moram na casa (S-29).
export const workspaces = pgTable(
  "workspaces",
  {
    id: pk(),
    name: text("name").notNull(),
    kind: workspaceKindEnum("kind").notNull().default("family"),
    locale: text("locale").notNull().default("pt-BR"),
    country: text("country").notNull().default("BR"),
    currency: text("currency").notNull().default("BRL"),
    timezone: text("timezone").notNull().default("America/Sao_Paulo"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    check("workspaces_currency_check", sql`char_length(${t.currency}) = 3`),
  ],
);

export const workspaceId = () =>
  uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id);

// Membro é uma pessoa da casa. Pode existir antes de ter login (S-75): o convite
// liga a conta dela depois. Com login, user_id aponta para auth.user.
export const members = pgTable(
  "members",
  {
    id: pk(),
    workspaceId: workspaceId(),
    userId: uuid("user_id").references(() => authUsers.id, {
      onDelete: "restrict",
    }),
    role: memberRoleEnum("role").notNull(),
    displayName: text("display_name").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("members_workspace_user_key").on(t.workspaceId, t.userId),
    unique("members_workspace_id_key").on(t.workspaceId, t.id),
  ],
);

// Portador tem cartão, mesmo sem login (FR-22).
export const holders = pgTable(
  "holders",
  {
    id: pk(),
    workspaceId: workspaceId(),
    memberId: uuid("member_id"),
    name: text("name").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("holders_workspace_id_key").on(t.workspaceId, t.id),
    foreignKey({
      name: "holders_member_fk",
      columns: [t.workspaceId, t.memberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
  ],
);

// O aceite do convite (busca por token sem casa definida) é desenhado na F5-07.
export const invites = pgTable(
  "invites",
  {
    id: pk(),
    workspaceId: workspaceId(),
    tokenHash: text("token_hash").notNull().unique(),
    createdByMemberId: uuid("created_by_member_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    ...auditColumns(),
  },
  (t) => [
    foreignKey({
      name: "invites_creator_fk",
      columns: [t.workspaceId, t.createdByMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
  ],
);
