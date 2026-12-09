import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { categoriesOf, currentStep, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { CategoryManager } from "@/modules/finance/components/category-manager";
import { Loading } from "@/ui/loading";
import { Mascot } from "@/ui/mascot";

export const generateMetadata = () => pageMeta((m) => m.categoryPage.metaTitle);

export default function StartCategoriesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const m = await getMessages();
  const user = await requireUser();
  const current = await currentStep(user.id);
  if (current.step !== "done") redirect(stepPath(current.step));
  if (current.house.role !== "owner") redirect("/app");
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
      <header className="flex items-end gap-3 pt-[clamp(0.75rem,4dvh,2rem)] pb-[clamp(0.75rem,3dvh,1.5rem)]">
        <Mascot
          pose="with-phone"
          size={84}
          fluid="h-[min(11dvh,99px)]"
          priority
          className="animate-rise"
        />
        <h1 className="pb-2 font-display text-3xl font-bold leading-tight text-ink animate-rise [animation-delay:60ms]">
          {m.categoryPage.onboardingTitle}
        </h1>
      </header>
      <p className="pb-4 text-base text-muted">
        {m.categoryPage.onboardingLead}
      </p>
      <CategoryManager
        items={items}
        from="comecar"
        copy={m.categoryPage}
        errors={m.errors}
      />
      <Link
        href="/app"
        className="mt-6 inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-4 text-base font-semibold text-on-primary focus-visible:outline-3 focus-visible:outline-brand-leaf"
      >
        {m.categoryPage.continue}
      </Link>
    </>
  );
}
