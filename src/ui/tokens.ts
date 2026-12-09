// BROC colors. Source of truth: globals.css repeats them and a test checks they match.
// Income is green, expenses are neutral.

export const brand = {
  forest: "#072718", // dark scenes
  leafDeep: "#0a7a3a", // crown shadow
  leaf: "#1b9c52", // crown, fill only (white text fails 4.5)
  lime: "#c3e872", // stem, text only on forest
  honey: "#f5b83d", // benefit (VR)
} as const;

export type ColorTokens = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  onPrimary: string;
  primaryEdge: string;
  accent: string;
  onAccent: string;
  income: string;
  danger: string;
  warning: string;
  benefit: string;
  onBenefit: string;
};

export const palette = {
  light: {
    bg: "#f6f3ea",
    surface: "#ffffff",
    ink: "#10261a",
    muted: "#4a5a50",
    line: "#ddd6c4",
    primary: brand.leafDeep,
    onPrimary: "#ffffff",
    primaryEdge: "#075c2b",
    accent: brand.lime,
    onAccent: "#10261a",
    income: brand.leafDeep,
    danger: "#b3372f",
    warning: "#8a5a00",
    benefit: brand.honey,
    onBenefit: "#10261a",
  },
  dark: {
    bg: brand.forest,
    surface: "#0d331f",
    ink: "#eef3e6",
    muted: "#a9bfae",
    line: "#1d4630",
    primary: brand.lime,
    onPrimary: brand.forest,
    primaryEdge: "#8fb84a",
    accent: brand.lime,
    onAccent: brand.forest,
    income: "#6fdc8f",
    danger: "#ff8a80",
    warning: brand.honey,
    benefit: brand.honey,
    onBenefit: brand.forest,
  },
} satisfies Record<"light" | "dark", ColorTokens>;

export function cssVarName(key: keyof ColorTokens): string {
  return `--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
