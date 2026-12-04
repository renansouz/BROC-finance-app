import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { undoImportAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";
import { formatMoney } from "@/lib/money";
import { stepPath } from "@/lib/onboarding";
import { currentStep, importsOf, requireUser } from "@/lib/session";
import { ImportForm } from "./form";

export const metadata: Metadata = {
  title: getMessages().sheet.metaTitle,
  robots: { index: false, follow: false },
};

export default function ImportPage({
  searchParams,
}: PageProps<"/app/importar">) {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <Link
            href="/app/conta"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
          >
            {m.sheet.back}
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
}: Pick<PageProps<"/app/importar">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const { batches } = await importsOf(house);
  const { ok, desfeita } = await searchParams;
  const done = typeof ok === "string" && /^\d+$/.test(ok) ? Number(ok) : null;
  const notice = done
    ? m.sheet.imported.replace("{n}", String(done))
    : desfeita
      ? m.sheet.undone
      : null;
  const money = (v: number) =>
    formatMoney(v, { currency: house.currency, locale: house.locale });
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.sheet.title}
        </h1>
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
      <section
        aria-labelledby="aviso"
        className="mb-5 rounded-2xl border-2 border-warning/50 bg-warning/10 px-4 py-3"
      >
        <h2 id="aviso" className="text-base font-bold text-ink">
          {m.sheet.warnTitle}
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink">
          {m.sheet.warn.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </section>
      <div className="mb-5 flex flex-col gap-1">
        <a
          href="/app/importar/modelo"
          download
          className="inline-flex min-h-12 items-center justify-center rounded-2xl border-2 border-primary px-4 text-base font-semibold text-primary hover:bg-primary/10 focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.sheet.template}
        </a>
        <p className="text-sm text-muted">{m.sheet.templateHint}</p>
      </div>
      <ImportForm copy={m.sheet} errors={m.errors} />
      <section className="mt-8 flex flex-col gap-2" aria-labelledby="feitas">
        <h2 id="feitas" className="text-base font-bold text-ink">
          {m.sheet.last}
        </h2>
        {batches.length === 0 ? (
          <p className="text-sm text-muted">{m.sheet.none}</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface">
            {batches.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 text-sm text-ink">
                  {m.sheet.rows.replace("{n}", String(b.rowCount))} ·{" "}
                  {money(b.totalMinor)}
                </span>
                <form action={undoImportAction}>
                  <input type="hidden" name="id" value={b.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full px-2 text-sm font-semibold text-muted hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
                  >
                    {m.sheet.undo}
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
