import { pgEnum } from "drizzle-orm/pg-core";

// Uso da casa: só a pessoa ou em família (casal, família, quem mora junto). S-71.
export const workspaceKindEnum = pgEnum("workspace_kind", [
  "individual",
  "family",
]);
export const memberRoleEnum = pgEnum("member_role", ["owner", "member"]);
export const ownershipEnum = pgEnum("ownership", ["individual", "shared"]);
export const accountTypeEnum = pgEnum("account_type", [
  "checking",
  "savings",
  "cash",
  "benefit",
  "credit_liability",
]);
export const instrumentTypeEnum = pgEnum("instrument_type", [
  "debit_card",
  "credit_card",
  "benefit_card",
  "pix",
  "cash",
  "other",
]);
export const entryKindEnum = pgEnum("entry_kind", [
  "expense",
  "income",
  "salary",
  "benefit_credit",
  "cashback",
  "fee",
  "refund",
  "adjustment",
]);
export const entryDirectionEnum = pgEnum("entry_direction", ["in", "out"]);
