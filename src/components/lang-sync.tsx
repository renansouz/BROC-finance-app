"use client";

import { useEffect } from "react";

// O <html> é estático (o layout raiz não pode ler o cookie sem bloquear a página);
// aqui o atributo lang passa a valer o idioma da pessoa assim que a tela abre.
export function LangEffect({ locale }: { locale: string }) {
  useEffect(() => {
    const root = document.documentElement;
    // A landing fixa o idioma pelo endereço (/ ou /en).
    if (root.dataset.langLocked !== undefined) return;
    root.lang = locale;
  }, [locale]);
  return null;
}
