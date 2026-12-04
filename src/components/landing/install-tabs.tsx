"use client";

import { useEffect, useId, useState } from "react";

type Platform = "iphone" | "android";

// Abre já na aba do sistema de quem está lendo; dá para trocar.
export function InstallTabs({
  labels,
  steps,
}: {
  labels: Record<Platform, string>;
  steps: Record<Platform, string[]>;
}) {
  const [tab, setTab] = useState<Platform>("iphone");
  const id = useId();
  useEffect(() => {
    if (/android/i.test(navigator.userAgent)) setTab("android");
  }, []);
  const platforms: Platform[] = ["iphone", "android"];
  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label={`${labels.iphone} / ${labels.android}`}
        className="inline-flex self-start rounded-full border border-line bg-surface p-1"
      >
        {platforms.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`${id}-${p}-tab`}
            aria-selected={tab === p}
            aria-controls={`${id}-${p}`}
            onClick={() => setTab(p)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-brand-leaf ${tab === p ? "bg-brand-forest text-white" : "text-muted hover:text-ink"}`}
          >
            {labels[p]}
          </button>
        ))}
      </div>
      {platforms.map((p) => (
        <ol
          key={p}
          id={`${id}-${p}`}
          role="tabpanel"
          aria-labelledby={`${id}-${p}-tab`}
          hidden={tab !== p}
          className="flex flex-col gap-4"
        >
          {steps[p].map((text, i) => (
            <li key={text} className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-brand-leaf font-display font-bold text-brand-leaf-deep">
                {i + 1}
              </span>
              <span className="pt-1.5 text-base text-ink lg:text-lg">
                {text}
              </span>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}
