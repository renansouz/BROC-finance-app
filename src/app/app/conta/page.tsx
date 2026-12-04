import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { currentStep, requireUser } from "@/lib/session";
import { ProfileForm } from "./form";

export const metadata: Metadata = {
  title: getMessages().account.metaTitle,
  robots: { index: false, follow: false },
};

export default function AccountPage({ searchParams }: PageProps<"/app/conta">) {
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
            {m.account.back}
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
}: Pick<PageProps<"/app/conta">, "searchParams">) {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { salvo } = await searchParams;
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.account.title}
        </h1>
      </section>
      {salvo ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-ink animate-rise"
        >
          <Mascot pose="dando-joia" size={36} />
          {m.account.saved}
        </p>
      ) : null}
      <ProfileForm
        name={user.name}
        image={user.image}
        copy={m.account}
        errors={m.errors}
      />
      <section className="mt-8 flex flex-col gap-2" aria-labelledby="cfg">
        <h2 id="cfg" className="text-base font-bold text-ink">
          {m.account.settings}
        </h2>
        <dl className="divide-y divide-line overflow-hidden rounded-2xl border-2 border-line bg-surface text-sm">
          <div className="flex justify-between gap-3 px-4 py-3">
            <dt className="text-muted">{m.account.houseCurrency}</dt>
            <dd className="font-semibold text-ink">{current.house.currency}</dd>
          </div>
          <div className="flex justify-between gap-3 px-4 py-3">
            <dt className="text-muted">{m.account.houseLanguage}</dt>
            <dd className="font-semibold text-ink">
              {m.account.languageValue}
            </dd>
          </div>
        </dl>
      </section>
      <section className="mt-6 flex flex-col gap-2" aria-labelledby="tools">
        <h2 id="tools" className="text-base font-bold text-ink">
          {m.account.tools}
        </h2>
        <Link
          href="/app/importar"
          className="flex min-h-14 flex-col justify-center rounded-2xl border-2 border-line bg-surface px-4 py-2 hover:border-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          <span className="text-sm font-semibold text-ink">
            {m.account.importLink}
          </span>
          <span className="text-sm text-muted">{m.account.importHint}</span>
        </Link>
        <Link
          href="/app/conta/categorias"
          className="flex min-h-14 flex-col justify-center rounded-2xl border-2 border-line bg-surface px-4 py-2 hover:border-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          <span className="text-sm font-semibold text-ink">
            {m.account.categoriesLink}
          </span>
          <span className="text-sm text-muted">{m.account.categoriesHint}</span>
        </Link>
      </section>
      <form action={signOutAction} className="mt-8">
        <button
          type="submit"
          className="min-h-12 w-full rounded-2xl border-2 border-line px-4 text-base font-semibold text-ink hover:border-danger hover:text-danger focus-visible:outline-3 focus-visible:outline-brand-leaf"
        >
          {m.common.signOut}
        </button>
      </form>
    </>
  );
}
