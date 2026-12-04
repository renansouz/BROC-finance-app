"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { ScreenCopy } from "./data";
import { Phone } from "./phone";
import { ExpenseScreen, HomeScreen } from "./screens";

type Frame = {
  screen: "form" | "home";
  amount: string;
  food: boolean;
  pressed: boolean;
  ms: number;
};

// O roteiro do celular do topo: digita o valor, escolhe a categoria, anota, e o gasto
// aparece na lista. Os tempos imitam um dedo sem pressa.
function script(locale: Locale): Frame[] {
  const sep = locale === "en" ? "." : ",";
  const typed = ["2", "23", `23${sep}`, `23${sep}9`, `23${sep}90`];
  const f = (p: Partial<Frame> & { ms: number }): Frame => ({
    screen: "form",
    amount: "",
    food: false,
    pressed: false,
    ...p,
  });
  return [
    f({ ms: 900 }),
    ...typed.map((amount) => f({ amount, ms: 170 })),
    f({ amount: typed[4], ms: 650 }),
    f({ amount: typed[4], food: true, ms: 700 }),
    f({ amount: typed[4], food: true, pressed: true, ms: 220 }),
    { screen: "home", amount: "", food: false, pressed: false, ms: 3400 },
  ];
}

export function HeroDemo({
  m,
  locale,
  label,
}: {
  m: ScreenCopy;
  locale: Locale;
  label: string;
}) {
  const frames = script(locale);
  const last = frames.length - 1;
  const [i, setI] = useState(last);
  const [running, setRunning] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Só anima quando aparece na tela e quando a pessoa não pediu menos movimento.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => setRunning(e.isIntersecting), {
      threshold: 0.3,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(
      () => setI((n) => (n + 1) % frames.length),
      frames[i].ms,
    );
    return () => window.clearTimeout(id);
  }, [running, i, frames]);

  const frame = frames[i];
  return (
    <div ref={ref}>
      <Phone label={label} className="hero-phone">
        <div
          className={`absolute inset-0 transition-[opacity,transform] duration-500 ease-out ${frame.screen === "form" ? "opacity-100" : "pointer-events-none -translate-x-6 opacity-0"}`}
        >
          <ExpenseScreen
            m={m}
            amount={frame.amount}
            category={frame.food ? "food" : null}
            pressed={frame.pressed}
          />
        </div>
        <div
          className={`absolute inset-0 transition-[opacity,transform] duration-500 ease-out ${frame.screen === "home" ? "opacity-100" : "pointer-events-none translate-x-6 opacity-0"}`}
        >
          {frame.screen === "home" ? (
            <HomeScreen m={m} locale={locale} withNew notice />
          ) : (
            <HomeScreen m={m} locale={locale} />
          )}
        </div>
      </Phone>
    </div>
  );
}
