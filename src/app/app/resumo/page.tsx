import Link from "next/link";
import { redirect } from "next/navigation";
import {
  currentStep,
  firstName,
  requireUser,
  summaryOf,
  todayIn,
} from "@/core/auth/session";
import { fill } from "@/core/i18n";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { addMonths } from "@/lib/dates";
import { monthName } from "@/lib/day-label";
import { formatMoney } from "@/lib/money";
import { PageShell } from "@/ui/page-shell";

export const generateMetadata = () => pageMeta((m) => m.summary.metaTitle);

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export default function SummaryPage({
  searchParams,
}: PageProps<"/app/resumo">) {
  return (
    <PageShell backHref="/app" back={(m) => m.summary.back}>
      <Summary searchParams={searchParams} />
    </PageShell>
  );
}

async function Summary({
  searchParams,
}: Pick<PageProps<"/app/resumo">, "searchParams">) {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const today = todayIn(house);
  const asked = (await searchParams).month;
  const month =
    typeof asked === "string" && MONTH.test(asked) ? asked : today.slice(0, 7);
  const s = await summaryOf(house, month);
  const prev = addMonths(`${month}-01`, -1).slice(0, 7);
  const nextMonth = addMonths(`${month}-01`, 1).slice(0, 7);
  const isCurrent = month >= today.slice(0, 7);
  const family = house.kind === "family";
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  const catLabel = (key: string | null, name: string | null) =>
    key ? m.categories[key as keyof typeof m.categories] : (name ?? "");
  const max = Math.max(1, ...s.byCategory.map((c) => Math.abs(c.totalMinor)));
  const change =
    s.previousTotalMinor === 0
      ? m.summary.noBefore
      : s.changeMinor === 0
        ? m.summary.sameAsBefore
        : fill(
            s.changeMinor > 0
              ? m.summary.moreThanBefore
              : m.summary.lessThanBefore,
            { value: money(Math.abs(s.changeMinor)) },
          );
  const navLink =
    "inline-flex min-h-11 min-w-9 items-center justify-center rounded-full px-3 text-sm font-semibold text-primary hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf";
  return (
    <>
      <section className="flex items-center justify-between pt-[clamp(0.5rem,2dvh,1rem)] pb-3 animate-rise">
        <Link
          href={`/app/resumo?month=${prev}`}
          aria-label={m.summary.previous}
          className={navLink}
        >
          ‹
        </Link>
        <h1 className="font-display text-[clamp(1.1rem,5.4vw,1.75rem)] font-bold whitespace-nowrap text-ink">
          {fill(m.summary.title, { month: monthName(month, house.locale) })}
        </h1>
        {isCurrent ? (
          <span className="min-h-11 min-w-9" aria-hidden="true" />
        ) : (
          <Link
            href={`/app/resumo?month=${nextMonth}`}
            aria-label={m.summary.next}
            className={navLink}
          >
            ›
          </Link>
        )}
      </section>

      <div className="rounded-2xl border-b-4 border-primary-edge bg-primary px-5 py-4 text-on-primary animate-rise">
        <p className="text-sm font-semibold text-on-primary/90">
          {m.summary.total}
        </p>
        <p className="font-display text-[clamp(1.9rem,9vw,2.5rem)] font-bold tabular-nums">
          {money(s.totalMinor)}
        </p>
        <p className="text-sm text-on-primary/90">{change}</p>
      </div>

      {s.forecast.hasIncome ? (
        <section
          className="mt-4 flex flex-col gap-2 rounded-2xl border-2 border-line bg-surface px-4 py-3"
          aria-labelledby="prev"
        >
          <h2 id="prev" className="text-sm font-semibold text-muted">
            {m.summary.forecastTitle}
          </h2>
          <p
            className={`font-display text-[clamp(1.4rem,6.5vw,1.9rem)] font-bold tabular-nums ${s.forecast.leftMinor < 0 ? "text-danger" : "text-ink"}`}
          >
            {s.forecast.leftMinor === 0
              ? m.summary.leftZero
              : fill(
                  s.forecast.leftMinor > 0
                    ? m.summary.leftPositive
                    : m.summary.leftNegative,
                  { value: money(Math.abs(s.forecast.leftMinor)) },
                )}
          </p>
          <ul className="flex flex-col gap-1 text-sm text-ink">
            <li className="flex justify-between gap-3">
              <span>{m.summary.incomeLine}</span>
              <span className="tabular-nums">
                {money(s.forecast.incomeMinor)}
              </span>
            </li>
            <li className="flex justify-between gap-3">
              <span>{m.summary.spentLine}</span>
              <span className="tabular-nums">
                − {money(s.forecast.spentMinor)}
              </span>
            </li>
            <li className="flex justify-between gap-3">
              <span>{m.summary.billsToPayLine}</span>
              <span className="tabular-nums">
                − {money(s.forecast.billsToPayMinor)}
              </span>
            </li>
            {s.forecast.installmentsMinor > 0 ? (
              <li className="flex justify-between gap-3">
                <span>{m.summary.installmentsLine}</span>
                <span className="tabular-nums">
                  − {money(s.forecast.installmentsMinor)}
                </span>
              </li>
            ) : null}
          </ul>
          {s.forecast.incomeReceivedMinor > 0 ? (
            <p className="text-xs text-muted">
              {fill(m.summary.incomeReceived, {
                value: money(s.forecast.incomeReceivedMinor),
              })}
            </p>
          ) : null}
          <p className="text-xs text-muted">{m.summary.forecastNote}</p>
          <Link
            href="/app/receitas"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.summary.incomeLink}
          </Link>
        </section>
      ) : isCurrent ? (
        <section className="mt-4 flex flex-col gap-1 rounded-2xl border-2 border-line bg-surface px-4 py-3">
          <h2 className="text-base font-bold text-ink">
            {m.summary.noIncomeTitle}
          </h2>
          <p className="text-sm text-muted">{m.summary.noIncomeBody}</p>
          <Link
            href="/app/receitas/nova"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.summary.noIncomeCta}
          </Link>
        </section>
      ) : null}

      {s.byCategory.length === 0 ? (
        <p className="mt-4 rounded-2xl border-2 border-line bg-surface px-5 py-4 text-base text-muted">
          {m.summary.empty}
        </p>
      ) : (
        <>
          <section className="mt-5 flex flex-col gap-2" aria-labelledby="cat">
            <h2 id="cat" className="text-base font-bold text-ink">
              {m.summary.byCategory}
            </h2>
            <ul className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-surface p-4">
              {s.byCategory.map((c) => (
                <li
                  key={c.categoryId ?? "none"}
                  className="flex flex-col gap-1"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-semibold text-ink">
                      {catLabel(c.key, c.name)}
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                      {money(c.totalMinor)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full rounded-full bg-brand-leaf"
                      style={{
                        width: `${Math.max(2, Math.round((Math.max(0, c.totalMinor) / max) * 100))}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {family ? (
            <section className="mt-5 flex flex-col gap-2" aria-labelledby="pes">
              <h2 id="pes" className="text-base font-bold text-ink">
                {m.summary.byPerson}
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
                {s.byPerson.map((p) => (
                  <li
                    key={p.memberId ?? "shared"}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="truncate text-base text-ink">
                      {p.shared ? m.summary.shared : firstName(p.name ?? "")}
                    </span>
                    <span className="shrink-0 font-semibold text-ink tabular-nums">
                      {money(p.totalMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <section className="mt-5 flex flex-col gap-2" aria-labelledby="comp">
        <h2 id="comp" className="text-base font-bold text-ink">
          {m.summary.commitments}
        </h2>
        {s.commitments.totalMinor === 0 &&
        s.commitments.billsPaidMinor === 0 ? (
          <p className="rounded-2xl border-2 border-line bg-surface px-5 py-3 text-sm text-muted">
            {m.summary.nothingLeft}
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
            <li className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-col">
                <Link
                  href="/app/contas"
                  className="text-base text-ink hover:underline"
                >
                  {m.summary.billsLeft}
                </Link>
                {s.commitments.billsOverdueCount > 0 ? (
                  <span className="text-sm font-semibold text-danger">
                    {fill(m.summary.billsOverdue, {
                      value: money(s.commitments.billsOverdueMinor),
                    })}
                  </span>
                ) : null}
              </div>
              <span className="font-semibold text-ink tabular-nums">
                {money(s.commitments.billsMinor)}
              </span>
            </li>
            {s.commitments.billsPaidMinor > 0 ? (
              <li className="flex items-center justify-between gap-3 px-4 py-3">
                <Link
                  href="/app/contas"
                  className="text-base text-ink hover:underline"
                >
                  {m.summary.billsPaid}
                </Link>
                <span className="font-semibold text-ink tabular-nums">
                  {money(s.commitments.billsPaidMinor)}
                </span>
              </li>
            ) : null}
            <li className="flex items-center justify-between gap-3 px-4 py-3">
              <Link
                href="/app/faturas"
                className="text-base text-ink hover:underline"
              >
                {m.summary.statementsLeft}
              </Link>
              <span className="font-semibold text-ink tabular-nums">
                {money(s.commitments.statementsMinor)}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-base font-bold text-ink">
                {m.summary.commitmentsTotal}
              </span>
              <span className="font-bold text-ink tabular-nums">
                {money(s.commitments.totalMinor)}
              </span>
            </li>
          </ul>
        )}
      </section>
      {family ? (
        <p className="mt-4 text-xs text-muted">{m.summary.note}</p>
      ) : null}
    </>
  );
}
