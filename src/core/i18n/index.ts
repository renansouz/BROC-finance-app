import { en } from "@/core/i18n/messages/en";
import { type Messages, ptBR } from "@/core/i18n/messages/pt-BR";
import type { Locale } from "./config";

export type { ErrorCode, Messages } from "@/core/i18n/messages/pt-BR";

const catalogs: Record<Locale, Messages> = { "pt-BR": ptBR, en };

export function messagesFor(locale: Locale): Messages {
  return catalogs[locale];
}

export function defaultCategoryNamesAllLocales(): string[] {
  return Object.values(catalogs).flatMap((c) => Object.values(c.categories));
}

// fill("Oi, {name}.", { name: "Ana" })
export function fill(template: string, values: Record<string, string>) {
  return template.replace(
    /\{(\w+)\}/g,
    (_, k: string) => values[k] ?? `{${k}}`,
  );
}
