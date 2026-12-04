import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { undoBenefitCreditAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import { benefitsOf, currentStep, requireUser, todayIn } from "@/lib/session";
import { CreditForm } from "./form";

export const metadata: Metadata = {
  title: getMessages().vr.metaTitle,
  robots: { index: false, follow: false },
};

export default function VrPage({ searchParams }: PageProps<"/app/vr">) {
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
            {m.vr.back}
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
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Content({
  searchParams,
}: Pick<PageProps<"/app/vr">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { benefits, credits } = await benefitsOf(house);
  // Quem não tem VR não tem tela de VR.
  if (benefits.length === 0) redirect("/app");
  const { recarga, desfeita } = await searchParams;
  const notice = recarga ? m.vr.done : desfeita ? m.vr.undone : null;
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
          {m.vr.title}
        </h1>
        <p className="mt-2 text-base text-muted">{m.vr.lead}</p>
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
      <ul className="flex flex-col gap-3">
        {benefits.map((b) => (
          <li
            key={b.instrumentId}
            className="rounded-2xl border-b-4 border-primary-edge bg-primary px-5 py-4 text-on-primary"
          >
            <p className="text-sm font-semibold text-on-primary/90">
              {b.name} · {m.vr.balance}
            </p>
            <p className="font-display text-[clamp(1.9rem,9vw,2.5rem)] font-bold tabular-nums">
              {money(b.balanceMinor)}
            </p>
          </li>
        ))}
      </ul>
      <section className="mt-5 flex flex-col gap-3" aria-labelledby="rec">
        <h2 id="rec" className="text-base font-bold text-ink">
          {m.vr.recharge}
        </h2>
        <CreditForm
          today={todayIn(house)}
          options={benefits.map((b) => ({
            value: b.instrumentId,
            label: b.name,
          }))}
          copy={m.vr}
          errors={m.errors}
        />
      </section>
      <section className="mt-6 flex flex-col gap-2" aria-labelledby="ult">
        <h2 id="ult" className="text-base font-bold text-ink">
          {m.vr.last}
        </h2>
        {credits.length === 0 ? (
          <p className="text-sm text-muted">{m.vr.noneYet}</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
            {credits.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 truncate text-sm text-ink">
                  {c.name} · {dateLabel(c.date)}
                </span>
                <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                  {money(c.amountMinor)}
                </span>
                <form action={undoBenefitCreditAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full px-2 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
                  >
                    {m.vr.undo}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
