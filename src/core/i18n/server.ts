import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { type Messages, messagesFor } from "@/core/i18n";
import { LANG_COOKIE, type Locale, parseLocale } from "./config";

// The cookie is set on language change and on sign-in, so reading it is enough.
export const getLocale = cache(async (): Promise<Locale> => {
  const jar = await cookies();
  return parseLocale(jar.get(LANG_COOKIE)?.value);
});

export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLocale());
}
