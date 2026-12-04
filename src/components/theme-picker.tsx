"use client";

import { useEffect, useState } from "react";
import { applyTheme, parseTheme, THEME_KEY, type Theme } from "@/lib/theme";

type Props = {
  legend: string;
  hint: string;
  labels: Record<Theme, string>;
};

const ORDER: Theme[] = ["light", "dark", "system"];

// Seletor de tema (Claro, Escuro, Igual ao aparelho). Lê a escolha guardada depois de
// montar, para o HTML do servidor ser igual para todo mundo.
export function ThemePicker({ legend, hint, labels }: Props) {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    try {
      setTheme(parseTheme(localStorage.getItem(THEME_KEY)));
    } catch {
      // Sem armazenamento: fica no padrão.
    }
  }, []);
  // "Igual ao aparelho": acompanha a troca do sistema enquanto a tela está aberta.
  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () =>
      applyTheme("system", {
        doc: document,
        storage: localStorage,
        systemDark: mq.matches,
      });
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [theme]);

  function pick(next: Theme) {
    setTheme(next);
    applyTheme(next, {
      doc: document,
      storage: localStorage,
      systemDark: matchMedia("(prefers-color-scheme: dark)").matches,
    });
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-base font-bold text-ink">{legend}</legend>
      <p className="text-sm text-muted">{hint}</p>
      <div className="grid grid-cols-3 gap-2">
        {ORDER.map((t) => (
          <label
            key={t}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border-2 border-line bg-surface px-2 text-center text-sm font-semibold text-ink has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-leaf"
          >
            <input
              type="radio"
              name="tema"
              value={t}
              checked={theme === t}
              onChange={() => pick(t)}
              className="sr-only"
            />
            {labels[t]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
