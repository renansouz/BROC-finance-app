import Link from "next/link";
import { redirect } from "next/navigation";
import {
  currentStep,
  incomesFor,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { fill } from "@/core/i18n";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { canChangeIncome } from "@/modules/finance/income/service";
import { buttonClass } from "@/ui/button";
import { Notice } from "@/ui/notice";
import { PageShell } from "@/ui/page-shell";
import { PageTitle } from "@/ui/page-title";
import { IncomeRow } from "./income-row";

export const generateMetadata = () => pageMeta((m) => m.income.metaTitle);

export default function IncomeListPage({
  searchParams,
}: PageProps<"/app/receitas">) {
  return (
    <PageShell backHref="/app" back={(m) => m.income.back}>
      <List searchParams={searchParams} />
    </PageShell>
  );
}

async function List({
  searchParams,
}: Pick<PageProps<"/app/receitas">, "searchParams">) {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const today = todayIn(house);
  const { created, updated, deleted, received } = await searchParams;
  const notice = created
    ? m.income.created
    : updated
      ? m.income.updated
      : deleted
        ? m.income.deleted
        : received
          ? m.income.receivedDone
          : null;
  const { current: now, next } = await incomesFor(house, today);
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  const dateLabel = (d: string) =>
    new Intl.DateTimeFormat(house.locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${d}T00:00:00Z`));
  const input = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  const expectedTotal = now
    .filter((i) => i.status !== "skipped")
    .reduce((s, i) => s + i.amountMinor, 0);
  const group = (title: string, rows: typeof now) =>
    rows.length === 0 ? null : (
      <section className="flex flex-col gap-1">
        <h2 className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {title}
        </h2>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
          {rows.map((i) => (
            <IncomeRow
              key={i.id}
              id={i.id}
              ruleId={i.ruleId}
              name={i.name}
              dateLabel={
                i.status === "received" && i.receivedDate
                  ? fill(m.income.receivedOn, {
                      date: dateLabel(i.receivedDate),
                    })
                  : fill(m.income.expected, { date: dateLabel(i.expectedDate) })
              }
              amountLabel={money(i.amountMinor)}
              amountInput={input(i.amountMinor)}
              status={i.status as "planned" | "received" | "skipped"}
              canEdit={canChangeIncome(i, house.memberId)}
              today={today}
              copy={m.income}
              errors={m.errors}
            />
          ))}
        </ul>
      </section>
    );
  return (
    <>
      <PageTitle title={m.income.title} lead={m.income.lead} />
      {notice ? (
        <Notice params={["created", "updated", "deleted", "received"]}>
          {notice}
        </Notice>
      ) : null}
      {now.length + next.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.income.empty}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {expectedTotal > 0 ? (
            <p className="text-sm font-semibold text-ink">
              {fill(m.income.totalLine, { value: money(expectedTotal) })}
            </p>
          ) : null}
          {group(
            `${m.income.thisMonth} · ${monthName(today.slice(0, 7), house.locale)}`,
            now,
          )}
          {group(m.income.nextMonth, next)}
        </div>
      )}
      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),0.25rem)]">
        <Link href="/app/receitas/nova" className={buttonClass("primary")}>
          {m.income.add}
        </Link>
      </div>
    </>
  );
}
