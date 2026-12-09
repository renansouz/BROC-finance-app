// The theme lives on the device (localStorage), not the account, so pages stay static.
export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "broc.theme";
export const THEMES: readonly Theme[] = ["light", "dark", "system"];

export const THEME_COLORS = { light: "#f6f3ea", dark: "#072718" } as const;

export function parseTheme(raw: string | null | undefined): Theme {
  return THEMES.find((t) => t === raw) ?? "light";
}

export function resolveTheme(
  theme: Theme,
  systemDark: boolean,
): "light" | "dark" {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

// Runs in <head> before paint to avoid a flash. Hand-written ES5, and a test
// checks it matches resolveTheme.
export const THEME_INIT_SCRIPT = `try{var v=localStorage.getItem(${JSON.stringify(THEME_KEY)});var m=matchMedia("(prefers-color-scheme: dark)").matches;var d=v==="dark"||(v==="system"&&m);document.documentElement.classList.toggle("dark",d);var t=document.querySelector('meta[name="theme-color"]');if(t)t.setAttribute("content",d?${JSON.stringify(THEME_COLORS.dark)}:${JSON.stringify(THEME_COLORS.light)})}catch(e){}`;

type Deps = {
  doc: {
    documentElement: { classList: { toggle(c: string, on: boolean): unknown } };
    querySelector(
      sel: string,
    ): { setAttribute(n: string, v: string): void } | null;
  };
  storage: { setItem(k: string, v: string): void };
  systemDark: boolean;
};

export function applyTheme(theme: Theme, { doc, storage, systemDark }: Deps) {
  const resolved = resolveTheme(theme, systemDark);
  doc.documentElement.classList.toggle("dark", resolved === "dark");
  doc
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[resolved]);
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    // no storage, this visit only
  }
}
