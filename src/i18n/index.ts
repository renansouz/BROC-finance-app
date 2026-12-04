import { defaultLocale, type Locale } from "./config";
import { type Messages, ptBR } from "./messages/pt-BR";

export type { ErrorCode, Messages } from "./messages/pt-BR";

const catalogs: Record<Locale, Messages> = { "pt-BR": ptBR };

// Hoje sempre pt-BR. Quando o inglês entrar, o idioma vem da preferência da pessoa
// (cookie) dentro do Suspense, e a landing ganha /en para o Google (E13).
export function getLocale(): Locale {
  return defaultLocale;
}

export function getMessages(locale: Locale = getLocale()): Messages {
  return catalogs[locale];
}

// Troca {chave} pelo valor: fill("Oi, {name}.", { name: "Renan" }).
export function fill(template: string, values: Record<string, string>) {
  return template.replace(
    /\{(\w+)\}/g,
    (_, k: string) => values[k] ?? `{${k}}`,
  );
}
