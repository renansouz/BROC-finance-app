import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { LANG_COOKIE, type Locale, parseLocale } from "./config";
import { type Messages, messagesFor } from "./index";

// Idioma do aparelho. O cookie é gravado ao escolher o idioma e ao entrar na conta,
// por isso ler só o cookie basta (sem consultar o banco a cada tela).
export const getLocale = cache(async (): Promise<Locale> => {
  const jar = await cookies();
  return parseLocale(jar.get(LANG_COOKIE)?.value);
});

export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLocale());
}
