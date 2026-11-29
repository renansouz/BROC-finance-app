// Cores do BROC. Paleta A, Floresta e mel, escolhida pelo Renan em 2026-11-29.
// PROVISÓRIA: a paleta final sai depois de ver o mascote (F1-07).
// Esta é a fonte; o globals.css repete os valores e um teste confere que batem.
// Receita é verde, despesa é neutra: ver tudo que sai em vermelho cansa.
export type ColorTokens = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  income: string;
  danger: string;
  warning: string;
};

export const palette = {
  light: {
    bg: "#f6f3ea",
    surface: "#ffffff",
    ink: "#14231b",
    muted: "#4a5a50",
    line: "#ddd6c4",
    primary: "#1f7a4d",
    onPrimary: "#ffffff",
    accent: "#f5b83d",
    onAccent: "#14231b",
    income: "#1b6e45",
    danger: "#b3372f",
    warning: "#8a5a00",
  },
  dark: {
    bg: "#101a14",
    surface: "#17241c",
    ink: "#eee9dc",
    muted: "#a9b5ad",
    line: "#2a3a30",
    primary: "#5bd08f",
    onPrimary: "#0b1f14",
    accent: "#f5b83d",
    onAccent: "#14231b",
    income: "#5bd08f",
    danger: "#ff8a80",
    warning: "#f5b83d",
  },
} satisfies Record<"light" | "dark", ColorTokens>;

export function cssVarName(key: keyof ColorTokens): string {
  return `--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
