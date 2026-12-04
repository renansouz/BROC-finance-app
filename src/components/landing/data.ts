import type { Messages } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { formatMoney } from "@/lib/money";

export type MockCopy = Messages["landing"]["mock"];

// Só os textos que as telas de exemplo usam: vão para o navegador junto do celular
// animado, então nada além disso.
export function screenCopy(m: Messages) {
  const e = m.expense;
  return {
    expense: {
      title: e.title,
      cancel: e.cancel,
      amount: e.amount,
      amountPlaceholder: e.amountPlaceholder,
      category: e.category,
      method: e.method,
      submit: e.submit,
      saved: e.saved,
    },
    categories: m.categories,
    hello: m.app.hello,
    mock: m.landing.mock,
  };
}
export type ScreenCopy = ReturnType<typeof screenCopy>;
export type CategoryKey = keyof Messages["categories"];

export const money = (minor: number, locale: Locale) =>
  formatMoney(minor, { currency: "BRL", locale });

// Gastos de exemplo das telas da landing. Valores em centavos, como no app.
export const MONTH_ITEMS: readonly {
  label: keyof MockCopy;
  category: CategoryKey;
  minor: number;
}[] = [
  { label: "groceries", category: "food", minor: 18740 },
  { label: "ride", category: "transport", minor: 4500 },
  { label: "movies", category: "leisure", minor: 12000 },
  { label: "pharmacy", category: "health", minor: 8990 },
];

export const NEW_ITEM = {
  label: "bakery",
  category: "food",
  minor: 2390,
} as const satisfies (typeof MONTH_ITEMS)[number];

export const MONTH_TOTAL = MONTH_ITEMS.reduce((sum, i) => sum + i.minor, 0);

// Resumo do mês (exemplo): a soma das categorias bate com o total mostrado.
export const SUMMARY: readonly { category: CategoryKey; minor: number }[] = [
  { category: "food", minor: 128460 },
  { category: "housing", minor: 95000 },
  { category: "transport", minor: 38720 },
  { category: "leisure", minor: 26900 },
  { category: "health", minor: 14350 },
];
export const SUMMARY_TOTAL = SUMMARY.reduce((sum, i) => sum + i.minor, 0);

// Uma semana qualquer, do bloco "O problema".
export const WEEK: readonly {
  item: keyof Messages["landing"]["problem"]["items"];
  minor: number;
}[] = [
  { item: "coffee", minor: 850 },
  { item: "ride", minor: 1990 },
  { item: "bakery", minor: 2390 },
  { item: "streaming", minor: 3990 },
  { item: "delivery", minor: 4200 },
  { item: "pharmacy", minor: 3140 },
  { item: "parking", minor: 1200 },
  { item: "snack", minor: 2780 },
];
export const WEEK_TOTAL = WEEK.reduce((sum, i) => sum + i.minor, 0);
