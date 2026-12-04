import { Wordmark } from "@/components/wordmark";
import { fill } from "@/i18n";
import type { Locale } from "@/i18n/config";
import {
  type CategoryKey,
  MONTH_ITEMS,
  MONTH_TOTAL,
  money,
  NEW_ITEM,
  type ScreenCopy,
} from "./data";

// Telas do app em miniatura, com as mesmas cores, fontes e textos do app de verdade.
// Desenhadas para a moldura de 300 px de src/components/landing/phone.tsx.

type Base = { m: ScreenCopy; locale: Locale };

const CATEGORY_ORDER: readonly CategoryKey[] = [
  "food",
  "transport",
  "housing",
  "leisure",
  "health",
  "education",
];

export function ExpenseScreen({
  m,
  amount,
  category,
  pressed = false,
}: {
  m: ScreenCopy;
  amount: string;
  category: CategoryKey | null;
  pressed?: boolean;
}) {
  return (
    <div className="flex h-full flex-col px-[18px] pt-[8px] pb-[22px]">
      <div className="flex items-center justify-between">
        <p className="font-display text-[22px] font-bold text-ink">
          {m.expense.title}
        </p>
        <span className="text-[12px] font-semibold text-muted">
          {m.expense.cancel}
        </span>
      </div>
      <p className="pt-[16px] pb-[6px] text-[12px] font-semibold text-ink">
        {m.expense.amount}
      </p>
      <div className="flex h-[64px] items-center gap-[6px] rounded-[16px] border-2 border-primary bg-surface px-[14px]">
        <span className="pt-[6px] text-[15px] font-bold text-muted">R$</span>
        <span
          className={`font-display text-[32px] font-bold tabular-nums ${amount ? "text-ink" : "text-muted/40"}`}
        >
          {amount || m.expense.amountPlaceholder}
        </span>
        <span className="h-[28px] w-[2px] animate-[broc-caret_1s_steps(1)_infinite] bg-primary" />
      </div>
      <p className="pt-[16px] pb-[8px] text-[12px] font-semibold text-ink">
        {m.expense.category}
      </p>
      <div className="flex flex-wrap gap-[6px]">
        {CATEGORY_ORDER.map((c) => (
          <span
            key={c}
            className={`rounded-full border-2 px-[11px] py-[6px] text-[11.5px] font-semibold transition-colors duration-300 ${
              c === category
                ? "border-primary bg-primary text-on-primary"
                : "border-line bg-surface text-ink"
            }`}
          >
            {m.categories[c]}
          </span>
        ))}
      </div>
      <p className="pt-[16px] pb-[8px] text-[12px] font-semibold text-ink">
        {m.expense.method}
      </p>
      <div className="flex gap-[6px]">
        <span className="rounded-full border-2 border-primary bg-primary px-[13px] py-[6px] text-[11.5px] font-semibold text-on-primary">
          Pix
        </span>
        <span className="rounded-full border-2 border-line bg-surface px-[13px] py-[6px] text-[11.5px] font-semibold text-ink">
          {m.mock.card}
        </span>
      </div>
      <div className="mt-auto">
        <span
          className={`flex h-[48px] items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-on-primary transition-[transform,border-width] duration-150 ${
            pressed
              ? "translate-y-[2px] border-b-2 border-primary-edge"
              : "border-b-4 border-primary-edge"
          }`}
        >
          {m.expense.submit}
        </span>
      </div>
    </div>
  );
}

export function HomeScreen({
  m,
  locale,
  withNew = false,
  notice = false,
}: Base & { withNew?: boolean; notice?: boolean }) {
  const items = withNew ? [NEW_ITEM, ...MONTH_ITEMS] : MONTH_ITEMS;
  const total = MONTH_TOTAL + (withNew ? NEW_ITEM.minor : 0);
  return (
    <div className="relative flex h-full flex-col px-[18px] pt-[8px]">
      <div className="flex items-center justify-between">
        <Wordmark className="text-[19px] text-ink" />
        <span className="flex size-[32px] items-center justify-center rounded-full bg-primary font-display text-[15px] font-bold text-on-primary">
          A
        </span>
      </div>
      <p className="pt-[14px] font-display text-[26px] font-bold leading-none text-ink">
        {fill(m.hello, { name: m.mock.partnerA })}
      </p>
      {notice ? (
        <div className="mt-[12px] flex items-center gap-[8px] rounded-[14px] border-2 border-primary/30 bg-primary/10 px-[12px] py-[8px] text-[12px] font-semibold text-ink animate-[broc-pop_420ms_cubic-bezier(0.2,0.8,0.2,1)_both]">
          <span className="flex size-[18px] items-center justify-center rounded-full bg-primary text-[11px] text-on-primary">
            ✓
          </span>
          {m.expense.saved}
        </div>
      ) : null}
      <div className="mt-[12px] rounded-[18px] border-b-4 border-primary-edge bg-primary px-[16px] py-[14px] text-on-primary">
        <p className="text-[12px] opacity-90">{m.mock.month}</p>
        <p className="font-display text-[28px] font-bold tabular-nums">
          {money(total, locale)}
        </p>
      </div>
      <p className="pt-[14px] pb-[6px] pl-[4px] text-[10.5px] font-bold tracking-wide text-muted uppercase">
        {m.mock.today}
      </p>
      <ul className="overflow-hidden rounded-[16px] border-2 border-line bg-surface">
        {items.map((i, idx) => (
          <li
            key={i.label}
            className={`flex items-center justify-between gap-2 border-line px-[12px] py-[9px] ${idx > 0 ? "border-t" : ""} ${
              withNew && idx === 0
                ? "animate-[broc-slide-in_520ms_cubic-bezier(0.2,0.8,0.2,1)_both] bg-accent/25"
                : ""
            }`}
          >
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-ink">
                {m.mock[i.label]}
              </span>
              <span className="block truncate text-[11px] text-muted">
                {m.categories[i.category]} · Pix
              </span>
            </span>
            <span className="text-[13px] font-semibold tabular-nums text-ink">
              {money(i.minor, locale)}
            </span>
          </li>
        ))}
      </ul>
      <span className="absolute inset-x-[18px] bottom-[22px] flex h-[46px] items-center justify-center rounded-full border-b-4 border-primary-edge bg-primary text-[14px] font-semibold text-on-primary shadow-[0_10px_24px_-10px_rgba(10,122,58,0.7)]">
        {m.mock.newExpense}
      </span>
    </div>
  );
}

// Tela inicial do celular, com o ícone do BROC entre outros apps.
export function LauncherScreen({
  tapped = false,
  appsLabel,
}: {
  tapped?: boolean;
  appsLabel?: string;
}) {
  const tiles = [
    "#f2c94c",
    "#56ccf2",
    "#eb5757",
    "#9b51e0",
    "#27ae60",
    "#f2994a",
    "#2f80ed",
    "#bb6bd9",
    "#6fcf97",
    "#e0e0e0",
    "#219653",
  ];
  return (
    <div className="flex h-full flex-col bg-[linear-gradient(160deg,#1b9c52_0%,#0a7a3a_45%,#072718_100%)] px-[22px] pt-[26px]">
      <div className="grid grid-cols-4 gap-x-[16px] gap-y-[18px]">
        {tiles.slice(0, 5).map((c) => (
          <AppTile key={c} color={c} />
        ))}
        <span className="flex flex-col items-center gap-[5px]">
          <span
            className={`relative size-[52px] overflow-hidden rounded-[14px] bg-[#f6f3ea] shadow-[0_6px_14px_rgba(0,0,0,0.3)] transition-transform duration-200 ${tapped ? "scale-90" : ""}`}
          >
            {/* biome-ignore lint/performance/noImgElement: ícone pequeno e fixo do próprio site */}
            <img
              src="/icons/icon-192.png"
              alt=""
              width={52}
              height={52}
              className="size-full"
            />
            {tapped ? (
              <span className="absolute inset-0 animate-[broc-ping_700ms_ease-out_both] rounded-[14px] bg-white/60" />
            ) : null}
          </span>
          <span className="text-[10px] font-semibold text-white">BROC.</span>
        </span>
        {tiles.slice(5).map((c) => (
          <AppTile key={c} color={c} />
        ))}
      </div>
      <div className="mt-auto mb-[18px] flex justify-around rounded-[26px] bg-white/20 px-[10px] py-[10px] backdrop-blur">
        {["#34c759", "#0a84ff", "#ff9f0a", "#f6f3ea"].map((c) => (
          <span
            key={c}
            className="size-[48px] rounded-[13px]"
            style={{ background: c }}
          />
        ))}
      </div>
      {appsLabel ? <span className="sr-only">{appsLabel}</span> : null}
    </div>
  );
}

function AppTile({ color }: { color: string }) {
  return (
    <span className="flex flex-col items-center gap-[5px]">
      <span
        className="size-[52px] rounded-[14px] shadow-[0_6px_14px_rgba(0,0,0,0.25)]"
        style={{ background: color }}
      />
      <span className="h-[6px] w-[34px] rounded-full bg-white/50" />
    </span>
  );
}
