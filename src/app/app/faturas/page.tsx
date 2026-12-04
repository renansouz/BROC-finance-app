import { redirect } from "next/navigation";
import { Notice } from "@/components/notice";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { fill } from "@/i18n";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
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

export const generateMetadata = () => pageMeta((m) => m.statements.metaTitle);

export default function FaturasPage({
  searchParams,
}: PageProps<"/app/faturas">) {
  return (
    <PageShell backHref="/app" back={(m) => m.statements.back}>
      <List searchParams={searchParams} />
    </PageShell>
  );
}

async function List({
  searchParams,
}: Pick<PageProps<"/app/faturas">, "searchParams">) {
  const m = await getMessages();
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
      <PageTitle title={m.statements.title} lead={m.statements.lead} />
      {pago ? <Notice params={["pago"]}>{m.statements.payDone}</Notice> : null}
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
