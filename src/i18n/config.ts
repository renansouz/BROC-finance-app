// Idiomas do BROC. Cada pessoa escolhe o seu; a casa não tem idioma.
// O tipo Messages obriga cada catálogo a ter todas as chaves, senão o build falha.
export const locales = ["pt-BR", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pt-BR";

// Cookie com o idioma do aparelho: vale nas telas sem login e antes da sessão abrir.
export const LANG_COOKIE = "broc.lang";

export function parseLocale(value: unknown): Locale {
  return locales.find((l) => l === value) ?? defaultLocale;
}
