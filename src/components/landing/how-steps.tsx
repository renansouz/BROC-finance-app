"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { ScreenCopy } from "./data";
import { Phone } from "./phone";
import { ExpenseScreen, HomeScreen, LauncherScreen } from "./screens";

type Step = { title: string; body: string };

function Screen({
  index,
  m,
  locale,
}: {
  index: number;
  m: ScreenCopy;
  locale: Locale;
}) {
  if (index === 0) return <LauncherScreen tapped />;
  if (index === 1)
    return (
      <ExpenseScreen
        m={m}
        amount={locale === "en" ? "23.90" : "23,90"}
        category="food"
      />
    );
  return <HomeScreen m={m} locale={locale} withNew notice />;
}

// Três passos. No computador o celular fica parado ao lado e troca de tela conforme
// o texto passa; no celular, cada passo é um cartão que desliza para o lado.
export function HowSteps({
  steps,
  m,
  locale,
}: {
  steps: Step[];
  m: ScreenCopy;
  locale: Locale;
}) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const idx = refs.current.indexOf(e.target as HTMLLIElement);
          if (idx >= 0) setActive(idx);
        }
      },
      { rootMargin: "-40% 0px -40% 0px" },
    );
    for (const el of refs.current) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div className="hidden gap-16 lg:grid lg:grid-cols-[1fr_auto]">
        <ol className="flex flex-col">
          {steps.map((s, i) => (
            <li
              key={s.title}
              ref={(el) => {
                refs.current[i] = el;
              }}
              className="flex min-h-[85vh] flex-col justify-center"
            >
              <StepText index={i} step={s} dim={active !== i} />
            </li>
          ))}
        </ol>
        <div className="relative">
          <div className="sticky top-[calc(50vh-315px)] py-6">
            <Phone scale={1}>
              {steps.map((s, i) => (
                <div
                  key={s.title}
                  className={`absolute inset-0 transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${active === i ? "opacity-100" : "translate-y-4 scale-[0.97] opacity-0"}`}
                >
                  <Screen index={i} m={m} locale={locale} />
                </div>
              ))}
            </Phone>
          </div>
        </div>
      </div>

      <ol className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] lg:hidden">
        {steps.map((s, i) => (
          <li
            key={s.title}
            className="flex w-[82%] max-w-[340px] shrink-0 snap-center flex-col gap-5 rounded-[28px] border border-line bg-surface p-5 shadow-[0_20px_40px_-28px_rgba(7,39,24,0.35)]"
          >
            <StepText index={i} step={s} />
            <div className="flex justify-center rounded-[22px] bg-bg pt-5">
              <div className="h-[300px] overflow-hidden">
                <Phone scale={0.62}>
                  <Screen index={i} m={m} locale={locale} />
                </Phone>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function StepText({
  index,
  step,
  dim = false,
}: {
  index: number;
  step: Step;
  dim?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-3 transition-[opacity,transform] duration-700 ease-out ${dim ? "translate-x-0 opacity-30" : "translate-x-2 opacity-100"}`}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-brand-forest font-display text-lg font-bold text-brand-lime">
        {index + 1}
      </span>
      <h3 className="font-display text-2xl font-bold leading-tight text-ink lg:text-4xl">
        {step.title}
      </h3>
      <p className="max-w-md text-base text-muted lg:text-lg">{step.body}</p>
    </div>
  );
}
