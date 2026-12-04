import { redirect } from "next/navigation";
import { undoBenefitCreditAction } from "@/app/actions";
import { Notice } from "@/components/notice";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import { benefitsOf, currentStep, requireUser, todayIn } from "@/lib/session";
import { CreditForm } from "./form";

export const generateMetadata = () => pageMeta((m) => m.vr.metaTitle);

export default function VrPage({ searchParams }: PageProps<"/app/vr">) {
  return (
    <PageShell backHref="/app" back={(m) => m.vr.back}>
      <Content searchParams={searchParams} />
    </PageShell>
  );
}

async function Content({
  searchParams,
}: Pick<PageProps<"/app/vr">, "searchParams">) {
  const m = await getMessages();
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
      <PageTitle title={m.vr.title} lead={m.vr.lead} />
      {notice ? (
        <Notice params={["recarga", "desfeita"]}>{notice}</Notice>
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
