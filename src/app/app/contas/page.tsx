import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mascot } from "@/components/mascot";
import { buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { fill, getMessages } from "@/i18n";
import { monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import {
  billsFor,
  currentStep,
  expenseFormData,
  requireUser,
  todayIn,
} from "@/lib/session";
import { BillRow } from "./bill-row";

export const metadata: Metadata = {
  title: getMessages().bills.metaTitle,
  robots: { index: false, follow: false },
};

export default function ContasPage({ searchParams }: PageProps<"/app/contas">) {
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
            {m.bills.back}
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
}: Pick<PageProps<"/app/contas">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const today = todayIn(house);
  const { criada, atualizada, excluida, paga } = await searchParams;
  const notice = criada
    ? m.bills.created
    : atualizada
      ? m.bills.updated
      : excluida
        ? m.bills.deleted
        : paga
          ? m.bills.paidDone
          : null;
  const { current: now, next } = await billsFor(house, today);
  const data = await expenseFormData(house);
  const methods = data.methods.map((x) => ({
    value: x.instrumentId,
    label: x.name,
  }));
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  const dateLabel = (d: string) =>
    new Intl.DateTimeFormat(house.locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${d}T00:00:00Z`));
  const input = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  const plannedTotal = now
    .filter((b) => b.status === "planned")
    .reduce((s, b) => s + b.amountMinor, 0);
  const group = (title: string, rows: typeof now) =>
    rows.length === 0 ? null : (
      <section className="flex flex-col gap-1">
        <h2 className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {title}
        </h2>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
          {rows.map((b) => (
            <BillRow
              key={b.id}
              id={b.id}
              ruleId={b.ruleId}
              name={b.name}
              dueLabel={fill(m.bills.due, { date: dateLabel(b.dueDate) })}
              amountLabel={money(b.amountMinor)}
              amountInput={input(b.amountMinor)}
              status={b.status as "planned" | "paid" | "skipped"}
              canEdit={b.registeredByMemberId === house.memberId}
              today={today}
              methods={methods}
              copy={m.bills}
              errors={m.errors}
            />
          ))}
        </ul>
      </section>
    );
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.bills.title}
        </h1>
        <p className="mt-2 text-base text-muted">{m.bills.lead}</p>
      </section>
      {notice ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink animate-rise"
        >
          <Mascot pose="dando-joia" size={36} />
          {notice}
        </p>
      ) : null}
      {now.length + next.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.bills.empty}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {plannedTotal > 0 ? (
            <p className="text-sm font-semibold text-ink">
              {fill(m.bills.totalPlanned, { value: money(plannedTotal) })}
            </p>
          ) : null}
          {group(
            `${m.bills.thisMonth} · ${monthName(today.slice(0, 7), house.locale)}`,
            now,
          )}
          {group(m.bills.nextMonth, next)}
        </div>
      )}
      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
        <Link href="/app/contas/nova" className={buttonClass("primary")}>
          {m.bills.add}
        </Link>
      </div>
    </>
  );
}
