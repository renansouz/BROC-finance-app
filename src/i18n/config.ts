// Idiomas do BROC (S-70). Hoje só pt-BR; o inglês entra no fim do v1 e o tipo
// Messages obriga o catálogo novo a ter todas as chaves, senão o build falha.
export const locales = ["pt-BR"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pt-BR";
