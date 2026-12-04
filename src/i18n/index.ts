import type { Locale } from "./config";
import { en } from "./messages/en";
import { type Messages, ptBR } from "./messages/pt-BR";

export type { ErrorCode, Messages } from "./messages/pt-BR";

const catalogs: Record<Locale, Messages> = { "pt-BR": ptBR, en };

// Catálogo de um idioma conhecido, sem ler a requisição: para páginas estáticas
// (landing), código fora de uma requisição e testes.
export function messagesFor(locale: Locale): Messages {
  return catalogs[locale];
}

// Nomes das categorias padrão em todos os idiomas: quem cria uma categoria própria não
// pode repetir nenhum deles.
export function defaultCategoryNamesAllLocales(): string[] {
  return Object.values(catalogs).flatMap((c) => Object.values(c.categories));
}

// Troca {chave} pelo valor: fill("Oi, {name}.", { name: "Renan" }).
export function fill(template: string, values: Record<string, string>) {
  return template.replace(
    /\{(\w+)\}/g,
    (_, k: string) => values[k] ?? `{${k}}`,
  );
}
