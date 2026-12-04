import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CategoryManager } from "@/components/category-manager";
import { Mascot } from "@/components/mascot";
import { Wordmark } from "@/components/wordmark";
import { getMessages } from "@/i18n";
import { stepPath } from "@/lib/onboarding";
import { categoriesOf, currentStep, requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: getMessages().categoryPage.metaTitle,
  robots: { index: false, follow: false },
};

export default function CategoriasPage() {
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
            {m.categoryPage.back}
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
          <Content />
        </Suspense>
      </div>
    </main>
  );
}

async function Content() {
  const m = getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  const rows = await categoriesOf(current.house.workspaceId);
  const items = rows.map((c) => ({
    id: c.id,
    custom: c.systemKey === null,
    label: c.systemKey
      ? m.categories[c.systemKey as keyof typeof m.categories]
      : (c.name ?? ""),
  }));
  return (
    <>
      <section className="pt-[clamp(0.75rem,3dvh,1.5rem)] pb-4 animate-rise">
        <h1 className="font-display text-[clamp(1.6rem,7.5vw,2rem)] font-bold leading-tight text-ink">
          {m.categoryPage.title}
        </h1>
        <p className="pt-2 text-base text-muted">{m.categoryPage.lead}</p>
      </section>
      <CategoryManager
        items={items}
        from="conta"
        copy={m.categoryPage}
        errors={m.errors}
      />
    </>
  );
}
