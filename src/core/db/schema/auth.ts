import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { auditColumns, pk } from "./columns";

// Better Auth tables in their own schema. broc_app can't read them.
// Property names are the ones Better Auth expects.
export const authSchema = pgSchema("auth");

const at = (name: string) => timestamp(name, { withTimezone: true });

export const authUsers = authSchema.table(
  "user",
  {
    id: pk(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    locale: text("locale").notNull().default("pt-BR"),
    ...auditColumns(),
  },
  (t) => [check("user_locale_check", sql`${t.locale} in ('pt-BR', 'en')`)],
);

export const authSessions = authSchema.table(
  "session",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: at("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...auditColumns(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const authAccounts = authSchema.table(
  "account",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    ...auditColumns(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const authVerifications = authSchema.table(
  "verification",
  {
    id: pk(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    ...auditColumns(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);
