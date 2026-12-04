// Tema do app. A escolha mora no aparelho (localStorage), não na conta: o
// celular pode ser escuro e o computador claro. Padrão: claro. Fica fora do
// servidor de propósito, para as páginas continuarem estáticas.
export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "broc.theme";
export const THEMES: readonly Theme[] = ["light", "dark", "system"];

// Cor da barra do navegador (meta theme-color) em cada tema.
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

// Roda no <head>, antes da primeira pintura, para a página não piscar de claro para
// escuro. Escrito à mão em ES5; o teste confere que concorda com resolveTheme.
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

// Quando a pessoa escolhe: aplica na hora e guarda para as próximas visitas.
export function applyTheme(theme: Theme, { doc, storage, systemDark }: Deps) {
  const resolved = resolveTheme(theme, systemDark);
  doc.documentElement.classList.toggle("dark", resolved === "dark");
  doc
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[resolved]);
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    // Sem armazenamento: vale só nesta visita.
  }
}
