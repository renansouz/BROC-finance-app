import { redirect } from "next/navigation";
import { CategoryManager } from "@/components/category-manager";
import { PageShell } from "@/components/page-shell";
import { PageTitle } from "@/components/page-title";
import { pageMeta } from "@/i18n/meta";
import { getMessages } from "@/i18n/server";
import { stepPath } from "@/lib/onboarding";
import { categoriesOf, currentStep, requireUser } from "@/lib/session";

export const generateMetadata = () => pageMeta((m) => m.categoryPage.metaTitle);

export default function CategoriasPage() {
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
