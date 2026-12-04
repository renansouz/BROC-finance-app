"use client";

import { type RefObject, useEffect } from "react";

// Depois de um envio com erro, leva o primeiro aviso (ou campo inválido) para o meio da
// tela: o erro pode estar fora da parte visível, longe do botão que a pessoa tocou.
// `state` é o resultado da ação; cada envio devolve um objeto novo, então o aviso
// aparece de novo mesmo quando o texto do erro é o mesmo.
export function useScrollToError(
  state: unknown,
  ref: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!state) return;
    const target = ref.current?.querySelector<HTMLElement>(
      '[role="alert"], [aria-invalid="true"]',
    );
    if (!target) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      block: "center",
      behavior: calm ? "auto" : "smooth",
    });
  }, [state, ref]);
}
