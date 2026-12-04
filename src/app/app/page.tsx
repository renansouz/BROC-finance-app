import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { fill, getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { currentStep, firstName, requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: getMessages().app.metaTitle,
  robots: { index: false, follow: false },
};

// Casca do app: o topo aparece na hora; o que depende da sessão chega em streaming.
export default function AppHome() {
  const m = getMessages();
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between">
          <Wordmark className="text-2xl text-ink" />
          <form action={signOutAction}>
            <button
              type="submit"
              className="min-h-11 rounded-full px-4 text-sm font-semibold text-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-brand-leaf"
            >
              {m.common.signOut}
            </button>
          </form>
        </header>
        <Suspense
          fallback={
            <div
              className="flex flex-1 flex-col items-center justify-center gap-3"
              aria-busy="true"
            >
              <Mascot pose="pensando" size={96} />
              <p className="text-sm text-muted">{m.app.loading}</p>
            </div>
          }
        >
          <Home />
        </Suspense>
      </div>
    </main>
  );
}

async function Home() {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const { house } = current;
  const family = house.kind === "family";
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-[clamp(1rem,4dvh,2rem)] animate-rise">
        {family ? (
          <p className="text-sm font-semibold text-muted">{house.name}</p>
        ) : null}
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,2.25rem)] font-bold leading-tight text-ink">
          {fill(m.app.hello, { name: firstName(user.name) })}
        </h1>
      </section>
      <section
        aria-labelledby="vazio"
        className="flex flex-col items-center gap-3 rounded-2xl border-2 border-line bg-surface px-5 py-[clamp(1.25rem,4dvh,2rem)] text-center animate-rise [animation-delay:80ms]"
      >
        <Mascot
          pose="feliz"
          size={132}
          fluid="h-[min(15dvh,156px)]"
          className="animate-float"
        />
        <h2 id="vazio" className="font-display text-xl font-bold text-ink">
          {m.app.emptyTitle}
        </h2>
        <p className="text-base text-muted [@media(max-height:600px)]:text-sm">
          {family ? m.app.emptyFamily : m.app.emptyIndividual}
        </p>
      </section>
      <div className="mt-auto pt-6">
        <Button disabled aria-describedby="em-breve">
          {m.app.addExpense}
        </Button>
        <p id="em-breve" className="pt-2 text-center text-sm text-muted">
          {m.common.soon}
        </p>
      </div>
    </>
  );
}
