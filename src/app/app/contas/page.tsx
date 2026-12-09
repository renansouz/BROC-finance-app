import Link from "next/link";
import { redirect } from "next/navigation";
import {
  billsFor,
  currentStep,
  defaultBillMethod,
  expenseFormData,
  requireUser,
  todayIn,
} from "@/core/auth/session";
import { fill } from "@/core/i18n";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { canChangeRule } from "@/modules/finance/bills/service";
import { buttonClass } from "@/ui/button";
import { Notice } from "@/ui/notice";
import { PageShell } from "@/ui/page-shell";
import { PageTitle } from "@/ui/page-title";
import { BillRow } from "./bill-row";

export const generateMetadata = () => pageMeta((m) => m.bills.metaTitle);

export default function BillsPage({ searchParams }: PageProps<"/app/contas">) {
  return (
    <PageShell backHref="/app" back={(m) => m.bills.back}>
      <List searchParams={searchParams} />
    </PageShell>
  );
}

async function List({
  searchParams,
}: Pick<PageProps<"/app/contas">, "searchParams">) {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const today = todayIn(house);
  const { created, updated, deleted, paid } = await searchParams;
  const notice = created
    ? m.bills.created
    : updated
      ? m.bills.updated
      : deleted
        ? m.bills.deleted
        : paid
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
  const paidTotal = now
    .filter((b) => b.status === "paid")
    .reduce((s, b) => s + b.amountMinor, 0);
  const allTotal = now
    .filter((b) => b.status !== "skipped")
    .reduce((s, b) => s + b.amountMinor, 0);
  const mine = new Set(methods.map((x) => x.value));
  const fallbackMethod = defaultBillMethod(data.methods);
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
              canEdit={canChangeRule(b, house.memberId)}
              overdue={b.status === "planned" && b.dueDate < today}
              estimated={b.amountKind === "variable"}
              defaultMethod={
                b.instrumentId && mine.has(b.instrumentId)
                  ? b.instrumentId
                  : fallbackMethod
              }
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
      <PageTitle title={m.bills.title} lead={m.bills.lead} />
      {notice ? (
        <Notice params={["created", "updated", "deleted", "paid"]}>
          {notice}
        </Notice>
      ) : null}
      {now.length + next.length === 0 ? (
        <p className="rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.bills.empty}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {allTotal > 0 ? (
            <p className="text-sm font-semibold text-ink">
              {fill(m.bills.totalPaidOf, {
                paid: money(paidTotal),
                total: money(allTotal),
              })}
              {plannedTotal > 0
                ? ` · ${fill(m.bills.totalPlanned, { value: money(plannedTotal) })}`
                : ""}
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
