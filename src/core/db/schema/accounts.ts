import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { auditColumns, pk, softDelete } from "./columns";
import { accountTypeEnum, instrumentTypeEnum, ownershipEnum } from "./enums";
import { holders, members, workspaceId } from "./workspace";

// Balance is never a column, it's the sum of entries.
// The opening balance is an adjustment entry.
export const financialAccounts = pgTable(
  "financial_accounts",
  {
    id: pk(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    type: accountTypeEnum("type").notNull(),
    ownership: ownershipEnum("ownership").notNull().default("shared"),
    ownerMemberId: uuid("owner_member_id"),
    restricted: boolean("restricted").notNull().default(false),
    currency: text("currency").notNull().default("BRL"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("financial_accounts_workspace_id_key").on(t.workspaceId, t.id),
    foreignKey({
      name: "financial_accounts_owner_fk",
      columns: [t.workspaceId, t.ownerMemberId],
      foreignColumns: [members.workspaceId, members.id],
    }),
    check(
      "financial_accounts_owner_check",
      sql`(${t.ownership} = 'individual') = (${t.ownerMemberId} is not null)`,
    ),
    check(
      "financial_accounts_benefit_check",
      sql`${t.type} <> 'benefit' or ${t.restricted}`,
    ),
    check(
      "financial_accounts_currency_check",
      sql`char_length(${t.currency}) = 3`,
    ),
  ],
);

export const cardProfiles = pgTable(
  "card_profiles",
  {
    id: pk(),
    workspaceId: workspaceId(),
    accountId: uuid("account_id").notNull(),
    closingDay: integer("closing_day").notNull(),
    dueDay: integer("due_day").notNull(),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("card_profiles_account_key").on(t.accountId),
    foreignKey({
      name: "card_profiles_account_fk",
      columns: [t.workspaceId, t.accountId],
      foreignColumns: [financialAccounts.workspaceId, financialAccounts.id],
    }),
    check("card_profiles_closing_check", sql`${t.closingDay} between 1 and 31`),
    check("card_profiles_due_check", sql`${t.dueDay} between 1 and 31`),
  ],
);

// Never store the full card number, only the last 4.
export const instruments = pgTable(
  "instruments",
  {
    id: pk(),
    workspaceId: workspaceId(),
    accountId: uuid("account_id").notNull(),
    holderId: uuid("holder_id").notNull(),
    name: text("name").notNull(),
    type: instrumentTypeEnum("type").notNull(),
    last4: text("last4"),
    ...softDelete(),
    ...auditColumns(),
  },
  (t) => [
    unique("instruments_workspace_id_key").on(t.workspaceId, t.id),
    foreignKey({
      name: "instruments_account_fk",
      columns: [t.workspaceId, t.accountId],
      foreignColumns: [financialAccounts.workspaceId, financialAccounts.id],
    }),
    foreignKey({
      name: "instruments_holder_fk",
      columns: [t.workspaceId, t.holderId],
      foreignColumns: [holders.workspaceId, holders.id],
    }),
    check(
      "instruments_last4_check",
      sql`${t.last4} is null or ${t.last4} ~ '^[0-9]{4}$'`,
    ),
  ],
);
