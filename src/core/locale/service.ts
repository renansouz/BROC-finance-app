import { eq } from "drizzle-orm";
import { authUsers } from "@/core/db/schema";
import type { Db } from "@/core/db/with-workspace";
import { type Locale, parseLocale } from "@/core/i18n/config";

export async function getUserLocale(db: Db, userId: string): Promise<Locale> {
  const [row] = await db
    .select({ locale: authUsers.locale })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  return parseLocale(row?.locale);
}

export async function setUserLocale(
  db: Db,
  userId: string,
  locale: Locale,
): Promise<void> {
  await db.update(authUsers).set({ locale }).where(eq(authUsers.id, userId));
}
