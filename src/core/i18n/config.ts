export const locales = ["pt-BR", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pt-BR";

export const LANG_COOKIE = "broc.lang";

export function parseLocale(value: unknown): Locale {
  return locales.find((l) => l === value) ?? defaultLocale;
}
