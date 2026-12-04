"use client";

import { useEffect, useRef, useState } from "react";

// Liga a entrada suave dos blocos [data-reveal] conforme aparecem na tela. Sem
// JavaScript, ou com menos movimento pedido no aparelho, tudo já aparece pronto.
export function RevealRoot() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("reveal-on");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-shown", "");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    for (const el of document.querySelectorAll("[data-reveal]")) io.observe(el);
    return () => {
      io.disconnect();
      root.classList.remove("reveal-on");
    };
  }, []);
  return null;
}

// Número que sobe até o valor quando aparece. Quem pediu menos movimento vê o final.
export function CountUp({
  to,
  format,
}: {
  to: number;
  format: "brl-pt" | "brl-en";
}) {
  const [value, setValue] = useState(to);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setValue(0);
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / 1400);
          const eased = 1 - (1 - t) ** 3;
          setValue(Math.round(to * eased));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to]);
  const locale = format === "brl-en" ? "en" : "pt-BR";
  const text = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "BRL",
  }).format(value / 100);
  return (
    <span ref={ref} className="tabular-nums">
      {text}
    </span>
  );
}

// A landing é sempre clara e tem idioma fixo pelo endereço (/ ou /en), seja qual for
// a preferência guardada para o app.
export function LandingLock({ locale }: { locale: string }) {
  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dataset.langLocked = "";
    root.classList.remove("dark");
    return () => {
      delete root.dataset.langLocked;
    };
  }, [locale]);
  return null;
}
