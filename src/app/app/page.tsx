import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoDismiss } from "@/components/auto-dismiss";
import { Avatar } from "@/components/avatar";
import { Mascot } from "@/components/mascot";
import { buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { fill, getMessages } from "@/i18n";
import { dayLabel, monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import {
  benefitsOf,
  currentStep,
  firstName,
  getCurrentUser,
  monthOf,
  peopleOf,
  requireUser,
  todayIn,
} from "@/lib/session";
import { InstallHint } from "./install-hint";

export const metadata: Metadata = {
  title: getMessages().app.metaTitle,
  robots: { index: false, follow: false },
};

// Casca do app: o topo aparece na hora; o que depende da sessão chega em streaming.
export default function AppHome({ searchParams }: PageProps<"/app">) {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <AccountLink />
        </header>
        <Suspense
          fallback={
            <div
              className="flex flex-1 flex-col items-center justify-center gap-3"
              aria-busy="true"
            >
              <Mascot pose="pensando" size={96} />
              <p className="text-sm text-muted">{m.app.loading}</p>
            </div>
          }
        >
          <Home searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Home({ searchParams }: Pick<PageProps<"/app">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { anotado, atualizado, excluido, estornado } = await searchParams;
  const notice = anotado
    ? m.expense.saved
    : atualizado
      ? m.expense.updated
      : excluido
        ? m.expense.deleted
        : estornado
          ? m.expense.refunded
          : null;
  const noticeParam = anotado
    ? "anotado"
    : atualizado
      ? "atualizado"
      : excluido
        ? "excluido"
        : "estornado";
  const today = todayIn(house);
  const month = today.slice(0, 7);
  const { items, totalMinor } = await monthOf(house, month);
  const family = house.kind === "family";
  const hasBenefit = (await benefitsOf(house)).benefits.length > 0;
  const waiting = family
    ? (await peopleOf(house.workspaceId)).some((p) => !p.hasLogin)
    : false;
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  const categoryLabel = (key: string | null, name: string | null) =>
    key ? m.categories[key as keyof typeof m.categories] : (name ?? "");
  const days = Map.groupBy(items, (i) => i.purchaseDate);

  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-[clamp(0.75rem,3dvh,1.5rem)] animate-rise">
        {family ? (
          <p className="text-sm font-semibold text-muted">{house.name}</p>
        ) : null}
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,2.25rem)] font-bold leading-tight text-ink">
          {fill(m.app.hello, { name: firstName(user.name) })}
        </h1>
      </section>

      <InstallHint copy={m.install} />

      {waiting ? (
        <p className="mb-4 flex items-center justify-between gap-3 rounded-2xl border-2 border-line bg-surface px-4 py-2 text-sm text-ink animate-rise">
          {m.app.inviteBanner}
          <Link
            href="/app/convidar"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.app.inviteCta}
          </Link>
        </p>
      ) : null}

      <nav aria-label={m.app.shortcuts} className="-mx-3 mb-3 flex flex-wrap">
        <Link
          href="/app/resumo"
          className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.summary.link}
        </Link>
        <Link
          href="/app/contas"
          className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.bills.link}
        </Link>
        <Link
          href="/app/faturas"
          className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.statements.link}
        </Link>
        {hasBenefit ? (
          <Link
            href="/app/vr"
            className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.vr.link}
          </Link>
        ) : null}
      </nav>

      {notice ? (
        <AutoDismiss
          param={noticeParam}
          className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink animate-rise"
        >
          <Mascot pose="dando-joia" size={36} />
          {notice}
        </AutoDismiss>
      ) : null}

      {items.length === 0 ? (
        <section
          aria-labelledby="vazio"
          className="flex flex-col items-center gap-3 rounded-2xl border-2 border-line bg-surface px-5 py-[clamp(1.25rem,4dvh,2rem)] text-center animate-rise [animation-delay:80ms]"
        >
          <Mascot
            pose="feliz"
            size={132}
            fluid="h-[min(15dvh,156px)]"
            className="animate-float"
          />
          <h2 id="vazio" className="font-display text-xl font-bold text-ink">
            {m.app.emptyTitle}
          </h2>
          <p className="text-base text-muted [@media(max-height:600px)]:text-sm">
            {family ? m.app.emptyFamily : m.app.emptyIndividual}
          </p>
        </section>
      ) : (
        <section
          aria-labelledby="mes"
          className="flex flex-col gap-4 animate-rise"
        >
          <div className="rounded-2xl border-b-4 border-primary-edge bg-primary px-5 py-4 text-on-primary">
            <h2 id="mes" className="text-sm font-semibold text-on-primary/90">
              {fill(m.month.total, { month: monthName(month, house.locale) })}
            </h2>
            <p className="font-display text-[clamp(1.9rem,9vw,2.5rem)] font-bold tabular-nums">
              {money(totalMinor)}
            </p>
          </div>
          {[...days].map(([date, rows]) => (
            <div key={date} className="flex flex-col gap-1">
              <h3 className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
                {dayLabel(date, today, house.locale, m.month)}
              </h3>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
                {rows.map((r) => (
                  <li key={r.id}>
                    {r.kind === "expense" &&
                    r.registeredByMemberId === house.memberId ? (
                      <Link
                        href={`/app/gasto/${r.id}`}
                        aria-label={`${m.expense.edit}: ${r.description ?? categoryLabel(r.categoryKey, r.categoryName)}, ${money(r.amountMinor)}`}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-bg focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-brand-leaf"
                      >
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-base font-semibold text-ink">
                            {r.description ??
                              categoryLabel(r.categoryKey, r.categoryName)}
                          </span>
                          <span className="truncate text-sm text-muted">
                            {[
                              r.description
                                ? categoryLabel(r.categoryKey, r.categoryName)
                                : null,
                              r.instrumentName,
                              family
                                ? r.ownership === "shared"
                                  ? m.month.shared
                                  : firstName(r.ownerName ?? "")
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold text-ink tabular-nums">
                          {money(r.amountMinor)}
                        </span>
                        <span aria-hidden="true" className="text-muted">
                          ›
                        </span>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-3">
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-base font-semibold text-ink">
                            {r.kind === "refund" ? `${m.month.refund}: ` : ""}
                            {r.description ??
                              categoryLabel(r.categoryKey, r.categoryName)}
                          </span>
                          <span className="truncate text-sm text-muted">
                            {[
                              r.description
                                ? categoryLabel(r.categoryKey, r.categoryName)
                                : null,
                              r.instrumentName,
                              family
                                ? r.ownership === "shared"
                                  ? m.month.shared
                                  : firstName(r.ownerName ?? "")
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold text-ink tabular-nums">
                          {r.kind === "refund"
                            ? `−${money(r.amountMinor)}`
                            : money(r.amountMinor)}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
        <Link href="/app/lancar" className={buttonClass("primary")}>
          {m.app.addExpense}
        </Link>
      </div>
    </>
  );
}

// O botão do topo é a conta da pessoa (foto ou inicial). Chega junto com a sessão.
function AccountLink() {
  const m = getMessages();
  return (
    <Suspense fallback={<span className="size-11" aria-hidden="true" />}>
      <AccountLinkInner label={m.account.open} />
    </Suspense>
  );
}

async function AccountLinkInner({ label }: { label: string }) {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <Link
      href="/app/conta"
      aria-label={label}
      className="inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-brand-leaf"
    >
      <Avatar name={user.name} image={user.image} size={40} />
    </Link>
  );
}
