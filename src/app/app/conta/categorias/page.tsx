import { redirect } from "next/navigation";
import { categoriesOf, currentStep, requireUser } from "@/core/auth/session";
import { pageMeta } from "@/core/i18n/meta";
import { getMessages } from "@/core/i18n/server";
import { stepPath } from "@/core/onboarding";
import { CategoryManager } from "@/modules/finance/components/category-manager";
import { PageShell } from "@/ui/page-shell";
import { PageTitle } from "@/ui/page-title";

export const generateMetadata = () => pageMeta((m) => m.categoryPage.metaTitle);

export default function CategoriesPage() {
  return (
    <PageShell backHref="/app/conta" back={(m) => m.categoryPage.back}>
      <Content />
    </PageShell>
  );
}

async function Content() {
  const m = await getMessages();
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
      <PageTitle title={m.categoryPage.title} lead={m.categoryPage.lead} />
      <CategoryManager
        items={items}
        from="conta"
        copy={m.categoryPage}
        errors={m.errors}
      />
    </>
  );
}
