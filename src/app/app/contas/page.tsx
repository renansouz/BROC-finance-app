import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/notice";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { buttonClass } from "@/components/ui/button";
import { canChangeRule } from "@/domain/bills/service";
import { fill } from "@/i18n";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import {
  billsFor,
  currentStep,
  defaultBillMethod,
  expenseFormData,
  requireUser,
  todayIn,
} from "@/lib/session";
import { BillRow } from "./bill-row";

export const generateMetadata = () => pageMeta((m) => m.bills.metaTitle);

export default function ContasPage({ searchParams }: PageProps<"/app/contas">) {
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
  const paidTotal = now
    .filter((b) => b.status === "paid")
    .reduce((s, b) => s + b.amountMinor, 0);
  const allTotal = now
    .filter((b) => b.status !== "skipped")
    .reduce((s, b) => s + b.amountMinor, 0);
  // Meio que vem marcado ao pagar: o da conta (se é meu), senão um Pix, senão o primeiro.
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
        <Notice params={["criada", "atualizada", "excluida", "paga"]}>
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
