import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { fill, getMessages } from "@/i18n";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import {
  currentStep,
  payingAccounts,
  requireUser,
  statementsFrom,
  todayIn,
} from "@/lib/session";
import { PayStatement } from "./pay";

export const metadata: Metadata = {
  title: getMessages().statements.metaTitle,
  robots: { index: false, follow: false },
};

export default function FaturasPage({
  searchParams,
}: PageProps<"/app/faturas">) {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <Link
            href="/app"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.statements.back}
          </Link>
        </header>
        <Suspense
          fallback={
            <div
              className="flex flex-1 items-center justify-center"
              aria-busy="true"
            >
              <Mascot pose="pensando" size={96} />
            </div>
          }
        >
          <List searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function List({
  searchParams,
}: Pick<PageProps<"/app/faturas">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const today = todayIn(house);
  const statements = await statementsFrom(house, today);
  const sources = await payingAccounts(house);
  const { pago } = await searchParams;
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  const dateLabel = (d: string) =>
    new Intl.DateTimeFormat(house.locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${d}T00:00:00Z`));
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.statements.title}
        </h1>
        <p className="mt-2 text-base text-muted">{m.statements.lead}</p>
      </section>
      {pago ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink animate-rise"
        >
          <Mascot pose="dando-joia" size={36} />
          {m.statements.payDone}
        </p>
      ) : null}
      {statements.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.statements.empty} {m.statements.emptyHint}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {statements.map((s) => (
            <li
              key={`${s.accountId}-${s.statementMonth}`}
              className="overflow-hidden rounded-2xl border-2 border-line bg-surface"
            >
              <div className="flex items-start justify-between gap-3 border-b-2 border-line px-4 py-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-ink">
                    {s.cardName}
                  </h2>
                  <p className="text-sm text-muted">
                    {fill(m.statements.due, { date: dateLabel(s.dueDate) })}
                  </p>
                  {s.paidMinor > 0 ? (
                    <p className="text-sm font-semibold text-primary">
                      {s.paidMinor >= s.totalMinor
                        ? m.statements.paid
                        : fill(m.statements.partial, {
                            paid: money(s.paidMinor),
                            total: money(s.totalMinor),
                          })}
                    </p>
                  ) : null}
                </div>
                <p className="shrink-0 font-display text-xl font-bold text-ink tabular-nums">
                  {money(s.totalMinor)}
                </p>
              </div>
              <ul className="divide-y divide-line">
                {s.items.map((i, idx) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: itens sem id próprio
                    key={idx}
                    className="flex items-center gap-3 px-4 py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">
                      {i.refund ? `${m.month.refund}: ` : ""}
                      {i.description ?? "—"}
                      {i.number && i.count
                        ? ` ${fill(m.statements.installment, { n: String(i.number), total: String(i.count) })}`
                        : ""}
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                      {money(i.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              {s.paidMinor < s.totalMinor ? (
                <PayStatement
                  cardAccountId={s.accountId}
                  statementMonth={s.statementMonth}
                  openLabel={money(s.totalMinor - s.paidMinor).replace(
                    /[^\d,.]/g,
                    "",
                  )}
                  today={today}
                  sources={sources}
                  copy={m.statements}
                  errors={m.errors}
                />
              ) : null}
              <p className="border-t-2 border-line px-4 py-2 text-xs text-muted">
                {fill(m.statements.bestDay, {
                  day: String(s.closingDay >= 31 ? 1 : s.closingDay + 1),
                })}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">{m.statements.dateNote}</p>
    </>
  );
}
